module.exports = {
  apps: [
    {
      name: 'plovdev-backend',
      script: 'server.js',

      // Cluster mode: one process per CPU core
      instances: 'max',
      exec_mode: 'cluster',

      // Restart policy
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',

      // Environment — production values come from the .env file on the server.
      // Do NOT put secrets here; this file is committed to Git.
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000,
      },

      // Log configuration
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,

      // Graceful shutdown: wait for in-flight requests to finish (ms)
      kill_timeout: 5001,
      listen_timeout: 10000,
    },
  ],
};
