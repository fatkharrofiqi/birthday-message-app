import 'dotenv/config';
import { db } from '@/config/database';
import { users } from '@/db/schema/users';

const TIMEZONE = 'Asia/Jakarta';
const BIRTHDAY = '1990-01-02'; // Today's date in Jakarta timezone (MM-DD will be used for matching)

// Sample first and last names for generating users
const firstNames = [
  'John',
  'Jane',
  'Bob',
  'Alice',
  'Charlie',
  'David',
  'Emma',
  'Frank',
  'Grace',
  'Henry',
  'Ivy',
  'Jack',
  'Kate',
  'Leo',
  'Mia',
  'Noah',
  'Olivia',
  'Peter',
  'Quinn',
  'Rose',
  'Sam',
  'Tina',
  'Uma',
  'Victor',
  'Wendy',
  'Xavier',
  'Yara',
  'Zach',
  'Amy',
  'Brian',
  'Clara',
  'Daniel',
  'Elena',
  'Felix',
  'Gina',
  'Hugo',
  'Iris',
  'James',
  'Kira',
  'Liam',
  'Maya',
  'Nick',
  'Olga',
  'Paul',
  'Ruby',
  'Steve',
  'Tara',
  'Umar',
  'Vera',
  'Will',
];

const lastNames = [
  'Doe',
  'Smith',
  'Johnson',
  'Williams',
  'Brown',
  'Jones',
  'Garcia',
  'Miller',
  'Davis',
  'Rodriguez',
  'Martinez',
  'Hernandez',
  'Lopez',
  'Gonzalez',
  'Wilson',
  'Anderson',
  'Thomas',
  'Taylor',
  'Moore',
  'Jackson',
  'Martin',
  'Lee',
  'Perez',
  'Thompson',
  'White',
  'Harris',
  'Sanchez',
  'Clark',
  'Ramirez',
  'Lewis',
  'Robinson',
  'Walker',
  'Young',
  'Allen',
  'King',
  'Wright',
  'Scott',
  'Torres',
  'Nguyen',
  'Hill',
  'Flores',
  'Green',
  'Adams',
  'Nelson',
  'Baker',
  'Hall',
  'Rivera',
  'Campbell',
  'Mitchell',
  'Carter',
];

// Generate 50 seed users
const seedUsers = Array.from({ length: 50 }, (_, i) => ({
  firstName: firstNames[i]!,
  lastName: lastNames[i]!,
  email: `${firstNames[i]!.toLowerCase()}.${lastNames[i]!.toLowerCase()}@example.com`,
  birthday: BIRTHDAY,
  timezone: TIMEZONE,
}));

async function seed() {
  console.log('🌱 Seeding database...');
  console.log(`   Timezone: ${TIMEZONE}`);
  console.log(`   Birthday: ${BIRTHDAY}`);

  for (const user of seedUsers) {
    try {
      const [created] = await db.insert(users).values(user).onConflictDoNothing().returning();

      if (created) {
        console.log(`   ✅ Created: ${user.firstName} ${user.lastName} (${user.email})`);
      } else {
        console.log(`   ⏭️  Skipped: ${user.email} (already exists)`);
      }
    } catch (error) {
      console.error(`   ❌ Failed: ${user.email}`, error);
    }
  }

  console.log('🌱 Seeding complete!');
  process.exit(0);
}

seed().catch((error) => {
  console.error('Seeding failed:', error);
  process.exit(1);
});
