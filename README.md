# Birthday Messages Application

A timezone-aware birthday message scheduling application built with TypeScript, Express, BullMQ, PostgreSQL, and Redis. The application automatically detects users' birthdays in their local timezone and sends personalized birthday messages at a configurable hour.

### Components

1. **Scheduler (Producer)**: Runs periodically to detect users with birthdays and queues jobs to BullMQ
2. **Worker (Consumer)**: Processes queued jobs and sends birthday messages via email service
3. **API**: RESTful HTTP API for user management and manual operations
4. **Redis**: Message queue backend for BullMQ and distributed locking
5. **PostgreSQL**: Persistent storage for users, messages, and queue metadata

### Application Modes

- **`APP_MODE=scheduler`**: Runs the birthday detection scheduler
- **`APP_MODE=worker`**: Processes queued birthday message jobs
- **`APP_MODE=api`**: Provides HTTP API endpoints

## Prerequisites

- **Node.js**: v20 or higher
- **pnpm**: Latest version (package manager)
- **Docker & Docker Compose**: For containerized deployment
- **PostgreSQL**
- **Redis**

### Install pnpm (if needed)

```bash
npm install -g pnpm
```

## Quick Start

### Docker Setup (Recommended)

The fastest way to get started is using Docker Compose:

```bash
# Clone and navigate to the project
cd birtday-messages-app

# Start all services (Redis, PostgreSQL, Scheduler, API, Worker)
pnpm docker:start

# Run database migrations and seed data
docker compose up migrations

# Verify services are running
pnpm docker:status
```

The API will be available at `http://localhost:3000`

### Local Development Setup

If you prefer to run services locally:

```bash
# Install dependencies
pnpm install

# Start Redis and PostgreSQL locally (or use Docker)
# Make sure they are accessible at localhost:6379 and localhost:5432

# Copy environment variables
cp .env.example .env

# Edit .env with your local database and Redis URLs
# DATABASE_URL=postgresql://postgres:postgres@localhost:5432/birthday_app
# REDIS_URL=redis://localhost:6379

# Generate database migrations
pnpm db:generate

# Run migrations
pnpm db:migrate

# Seed the database with test users
pnpm db:seed

# Start the application (choose mode)
# Terminal 1: Start scheduler
APP_MODE=scheduler pnpm dev

# Terminal 2: Start worker
APP_MODE=worker pnpm dev

# Terminal 3: Start API
APP_MODE=api pnpm dev
```

## Installation & Configuration

### Environment Variables

Create a `.env` file in the project root (copy from `.env.example`):

```bash
# Server Configuration
PORT=3000
NODE_ENV=development

# Database Configuration
DATABASE_URL=postgresql://birthday_user:birthday_password@db:5432/birthday_app

# PostgreSQL Docker Configuration
POSTGRES_DB=birthday_app
POSTGRES_USER=birthday_user
POSTGRES_PASSWORD=birthday_password

# Docker Port Mappings (optional)
REDIS_PORT=6378
DB_PORT=5433
API_PORT=3000

# Redis Configuration
REDIS_URL=redis://redis:6379

# Email Service Configuration
EMAIL_SERVICE_URL=https://email-service.digitalenvision.com.au/send-email

# Scheduler Configuration
MAX_RETRY_ATTEMPTS=5
RETRY_DELAY_MS=1000
BATCH_SIZE=100
BIRTHDAY_HOUR=9              # Hour to send birthday messages (0-23)
SCHEDULER_INTERVAL_MS=60000   # Scheduler interval in milliseconds (default: 1 minute)

# Worker Configuration
WORKER_CONCURRENCY=5
```

### Database Setup

#### Generate Migrations

```bash
pnpm db:generate
```

#### Run Migrations

```bash
# Docker
docker compose run --rm migrations

# Local
pnpm db:migrate
```

#### Seed Database

```bash
# Docker
docker compose run --rm api npm run db:seed

# Local
pnpm db:seed
```

This will create 50 test users with birthdays set to today's date in Asia/Jakarta timezone.

#### View Database (Optional)

```bash
# Open Drizzle Studio for database inspection
pnpm db:studio
```

## Available Scripts

### Development

```bash
pnpm dev              # Start application with hot reload (uses APP_MODE env var)
pnpm build            # Build TypeScript to JavaScript
pnpm start            # Start production server
```

### Testing

```bash
pnpm test             # Run tests in watch mode
pnpm test:run         # Run tests once
pnpm test:coverage    # Run tests with coverage report
```

### Code Quality

```bash
pnpm lint             # Check code with Biome
pnpm lint:fix         # Fix linting issues
pnpm format           # Format code with Biome
```

### Database Operations

```bash
pnpm db:generate      # Generate database migrations
pnpm db:migrate       # Run database migrations
pnpm db:push          # Push schema changes (development only)
pnpm db:studio        # Open Drizzle Studio
pnpm db:seed          # Seed database with test data
```

### Docker Management

```bash
pnpm docker:start            # Start all services
pnpm docker:start:build      # Build and start all services
pnpm docker:stop             # Stop all services
pnpm docker:restart          # Restart all services
pnpm docker:status           # Show service status
pnpm docker:logs             # View service logs
```

### Scaling

```bash
pnpm scale:worker <count>    # Scale worker instances (1-10)
pnpm scale:api <count>       # Scale API instances (1-10)
```

Example:
```bash
pnpm scale:worker 3    # Scale to 3 worker instances
```

## API Documentation

Base URL: `http://localhost:3000`

### Health Check

```http
GET /health
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2026-01-02T10:30:00.000Z"
}
```

### User Management

#### Create User

```http
POST /user
Content-Type: application/json

{
  "firstName": "John",
  "lastName": "Doe",
  "email": "john.doe@example.com",
  "birthday": "1990-01-02",
  "timezone": "America/New_York"
}
```

**Response:** `200 OK`
```json
{
    "success": true,
    "data": {
      "id": "uuid",
      "firstName": "John",
      "lastName": "Doe",
      "email": "john.doe@example.com",
      "birthday": "1990-01-02",
      "timezone": "America/New_York",
      "createdAt": "2026-01-02T10:30:00.000Z",
      "updatedAt": "2026-01-02T10:30:00.000Z"
    },
    "message": "User created successfully"
}
```

**Validation:**
- `firstName`: Required, max 100 characters
- `lastName`: Required, max 100 characters
- `email`: Required, valid email format, unique
- `birthday`: Required, valid date (YYYY-MM-DD)
- `timezone`: Required, valid IANA timezone (e.g., "America/New_York")

#### Get User

```http
GET /user/:id
```

**Response:** `200 OK`
```json
{
    "success": true,
    "data": {
      "id": "uuid",
      "firstName": "John",
      "lastName": "Doe",
      "email": "john.doe@example.com",
      "birthday": "1990-01-02",
      "timezone": "America/New_York",
      "createdAt": "2026-01-02T10:30:00.000Z",
      "updatedAt": "2026-01-02T10:30:00.000Z"
    }
}
```

#### Update User

```http
PUT /user/:id
Content-Type: application/json

{
  "firstName": "Jane",
  "lastName": "Smith",
  "email": "jane.smith@example.com",
  "birthday": "1990-05-15",
  "timezone": "Europe/London"
}
```

**Response:** `200 OK`
```json
{
    "success": true,
    "data": {
      "id": "uuid",
      "firstName": "Jane",
      "lastName": "Smith",
      "email": "jane.smith@example.com",
      "birthday": "1990-05-15",
      "timezone": "Europe/London",
      "createdAt": "2026-01-02T10:30:00.000Z",
      "updatedAt": "2026-01-02T10:31:00.000Z"
    },
    "message": "User updated successfully"
}
```

**Important:** When updating a user's birthday or timezone, the system automatically:
- Cancels any pending birthday message jobs for the old date/timezone
- Queues a new birthday message if the new birthday is today

#### Delete User

```http
DELETE /user/:id
```

**Response:** `204 No Content`

## Development Guide

### Project Structure

```
src/
├── config/           # Configuration files (env, database, redis)
├── controllers/      # Request handlers
├── db/               # Database schema, migrations, seed
├── middleware/       # Express middleware (validation, error handling)
├── routes/           # API route definitions
├── services/         # Business logic
│   └── templates/    # Message templates
├── types/            # TypeScript types and schemas
├── utils/            # Utility functions
├── app.ts            # Express app setup
└── index.ts          # Application entry point
```

### Adding New Message Types

The application uses an extensible architecture for message types. Here's how to add a new message type (e.g., Anniversary):

1. **Create a new template:**

```typescript
// src/services/templates/anniversaryTemplate.ts
import type { User } from '@/db/schema/users';
import type { IMessageTemplate } from '@/services/messageService';

export class AnniversaryTemplate implements IMessageTemplate {
  generateMessage(user: User): string {
    return `Happy Anniversary, ${user.firstName}!`;
  }

  generateJobId(userId: string, dateStr: string): string {
    return `anniversary-${userId}-${dateStr}`;
  }

  isDueToday(user: User): boolean {
    // Implement anniversary logic
    return false;
  }
}
```

2. **Create a new service:**

```typescript
// src/services/anniversaryService.ts
import { MESSAGE_TYPES } from '@/db/schema/messageQueue';
import { MessageService } from '@/services/messageService';
import { AnniversaryTemplate } from '@/services/templates/anniversaryTemplate';

export class AnniversaryService extends MessageService {
  constructor() {
    const template = new AnniversaryTemplate();
    super(template, MESSAGE_TYPES.ANNIVERSARY, 'anniversary-queue');
  }

  protected async getUsersWithMessageToday() {
    // Implement custom SQL query for anniversaries
    return [];
  }
}

export const anniversaryService = new AnniversaryService();
```

3. **Add MESSAGE_TYPE constant:**

```typescript
// src/db/schema/messageQueue.ts
export const MESSAGE_TYPES = {
  BIRTHDAY: 'birthday',
  ANNIVERSARY: 'anniversary',
} as const;
```

### Code Style

The project uses Biome for linting and formatting:

```bash
# Check code style
pnpm lint

# Auto-fix issues
pnpm lint:fix

# Format code
pnpm format
```

## Testing

### Running Tests

```bash
# Run all tests in watch mode
pnpm test

# Run all tests once
pnpm test:run

# Run tests with coverage
pnpm test:coverage
```

### Test Coverage

The project maintains comprehensive unit tests for all services:

- `birthdayService.test.ts`: Birthday scheduling and processing logic
- `birthdayTemplate.test.ts`: Message template generation
- `emailService.test.ts`: Email service integration
- `userService.test.ts`: User CRUD operations
- `validation.test.ts`: Input validation schemas
- `timezoneUtils.test.ts`: Timezone utilities

Coverage reports are generated in the `coverage/` directory.

## Deployment

### Docker Deployment

The application is fully containerized. Use Docker Compose for production deployment:

```bash
# Build and start all services
pnpm docker:start:build

# Check service status
pnpm docker:status

# View logs
pnpm docker:logs
```

### Scaling Workers

To handle increased load, scale the worker instances:

```bash
# Scale to 5 worker instances
pnpm scale:worker 5
```

### Production Configuration

For production deployment:

1. Set `NODE_ENV=production` in your `.env` file
2. Use strong database and Redis passwords
3. Configure proper email service credentials
4. Set appropriate `BIRTHDAY_HOUR` for your target timezone
5. Adjust `WORKER_CONCURRENCY` based on your server capacity
6. Set up monitoring and logging
7. Configure proper health checks and auto-restart policies

### Environment-Specific Settings

**Development:**
- `NODE_ENV=development`
- Enable verbose logging
- Use local database/Redis

**Production:**
- `NODE_ENV=production`
- Minimize logging
- Use managed database/Redis services
- Enable health checks

## Troubleshooting

### Common Issues

#### Workers not processing jobs

```bash
# Check worker logs
docker compose logs -f worker

# Verify Redis connection
docker compose exec redis redis-cli ping

# Check pending jobs in queue
docker compose exec api npx bullmq list -q birthday-queue
```

#### Database connection errors

```bash
# Verify database is running
docker compose ps db

# Check database logs
docker compose logs -f db

# Test connection
docker compose exec api psql $DATABASE_URL
```

#### Scheduler not detecting birthdays

```bash
# Check scheduler logs
docker compose logs -f scheduler

# Verify BIRTHDAY_HOUR setting
docker compose exec scheduler env | grep BIRTHDAY_HOUR

# Check current time in user's timezone
docker compose exec api node -e "console.log(new Date().toLocaleString('en-US', {timeZone: 'Asia/Jakarta'}))"
```

### Debugging

Enable verbose logging by setting appropriate log levels in your environment.

For detailed BullMQ job inspection, you can use Drizzle Studio or connect to Redis directly:

```bash
docker compose exec redis redis-cli
> KEYS bull:*
> HGETALL bull:queues:birthday-queue:*
```

## Technical Stack

### Core Dependencies

- **Express.js**: HTTP server framework
- **BullMQ**: Job queue system with Redis backend
- **Drizzle ORM**: Type-safe SQL toolkit
- **PostgreSQL**: Primary database
- **Redis**: Message queue and caching
- **Zod**: Runtime type validation
- **date-fns-tz**: Timezone-aware date manipulation
- **Axios**: HTTP client for email service

### Development Dependencies

- **TypeScript**: Type-safe JavaScript
- **Vitest**: Testing framework
- **Biome**: Linter and formatter
- **tsx**: TypeScript execution
- **Drizzle Kit**: Database toolkit
- **tsc-alias**: Path alias support for TypeScript