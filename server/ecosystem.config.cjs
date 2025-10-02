// ecosystem.config.cjs
module.exports = {
  apps: [
    {
      name: 'magiccat',
      script: 'index.js',          // entry file name
      cwd: './',             // run inside server/
      exec_mode: 'fork',           // or 'cluster' if you want multiple instances
      instances: 1,
      node_args: '--enable-source-maps',
      env: {
        NODE_ENV: 'production'
        // You can also set MONGODB_URI here if you prefer:
        // MONGODB_URI: 'mongodb://127.0.0.1:27017/magiccat'
      }
    }
  ]
};
