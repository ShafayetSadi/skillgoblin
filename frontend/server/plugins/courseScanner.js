import { scanCoursesOnStartup, setupFileWatcher, initialScanStatus, closeCourseWatchers, watcherInterval } from '../utils/courseWatcher';

// Nitro server plugin — completes the required-root startup scan before the
// server becomes ready, then starts the single chokidar watcher instance. This is the ONE place
// CHOKIDAR_POLLING_INTERVAL is parsed; setting it to 0 disables the watcher.
export default defineNitroPlugin(async (nitroApp) => {
  nitroApp.hooks.hook('close', closeCourseWatchers);
  const scanned = await scanCoursesOnStartup();
  if (!scanned) {
    throw new Error(`Startup course scan failed: ${initialScanStatus.error || 'unknown error'}`);
  }

  const watcher = setupFileWatcher(watcherInterval(process.env.CHOKIDAR_POLLING_INTERVAL));
  console.log('Library watcher:', !watcher ? 'disabled' :
    watcher.options.usePolling ? `polling every ${watcher.options.interval} ms` : 'native filesystem events');
});
