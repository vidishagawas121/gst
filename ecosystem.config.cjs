module.exports = {
  apps: [
    {
      name: 'easyinvoice',
      cwd: './server',
      script: './dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      autorestart: true,
      max_memory_restart: '512M',
      env_production: {
        NODE_ENV: 'production',
      },
    },
  ],
};
