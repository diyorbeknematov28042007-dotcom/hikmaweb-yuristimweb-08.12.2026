-- Run every five minutes, offset from the existing sweep jobs.
-- Disable if needed: select cron.unschedule('yuristim-abandoned-registration-v1');
select cron.schedule('yuristim-abandoned-registration-v1','2-57/5 * * * *',
  'select yuristim_maintenance.cleanup_abandoned_registrations(false);');
