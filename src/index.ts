import { env } from '@/config/env';
import { schedulerService } from '@/services/schedulerService';
import { workerService } from '@/services/workerService';
import app from './app';

async function main() {
  try {
    console.log('🚀 Starting Birthday Messages Application...');
    console.log(`📚 Mode: ${env.APP_MODE}`);
    console.log(`🌐 Environment: ${env.NODE_ENV}`);

    switch (env.APP_MODE) {
      case 'scheduler':
        console.log('🎂 Running in SCHEDULER mode (producer)');
        // Run recovery for any missed birthday messages
        await schedulerService.runRecovery();
        // Start the birthday scheduler (BullMQ producer)
        await schedulerService.start();
        break;
      case 'worker':
        console.log('👷 Running in WORKER mode (consumer)');
        // Start the worker (BullMQ consumer)
        await workerService.start();
        break;
      case 'api':
        console.log('🌐 Running in API mode');
        // Start the HTTP server (both scheduler and worker have API)
        app.listen(env.PORT, () => {
          console.log(`🌐 Server running on http://localhost:${env.PORT}`);
        });
        break;
    }

    // Graceful shutdown
    const shutdown = async () => {
      console.log('\n🛑 Shutting down...');

      switch (env.APP_MODE) {
        case 'scheduler':
          await schedulerService.stop();
          break;
        case 'worker':
          await workerService.stop();
          break;
      }

      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('❌ Failed to start application:', error);
    process.exit(1);
  }
}

main();
