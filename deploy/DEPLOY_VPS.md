# VPS Deployment Guide (via PuTTY / SSH)

This project is configured to run as a single Node.js service on a Linux VPS (`Ubuntu 22.04+ / 24.04`), serving both `/api/*` and the built React frontend (`client/dist`), behind PM2 and Nginx.

## 1. Connect via PuTTY & Install Prerequisites
```bash
sudo apt update && sudo apt upgrade -y
# Install Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs git nginx
# Install PM2 globally
sudo npm install -g pm2
```

(If using local MongoDB on the VPS instead of MongoDB Atlas, install `mongodb-org` and start `mongod`.)

## 2. Clone & Install Dependencies
```bash
cd /var/www
sudo git clone https://github.com/vidishagawas121/gst.git gst-erp
sudo chown -R $USER:$USER /var/www/gst-erp
cd /var/www/gst-erp
npm ci
```

## 3. Configure Environment Variables (No Hardcoded Secrets)
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Generate a strong JWT secret:
```bash
openssl rand -hex 32
```

Edit `server/.env` and set your real production values:
- `NODE_ENV=production`
- `PORT=5000`
- `HOST=0.0.0.0`
- `PUBLIC_URL=https://erp.yourdomain.com` (or `http://YOUR_VPS_IP:5000` if testing without domain)
- `CLIENT_URL=https://erp.yourdomain.com`
- `CORS_ORIGIN=https://erp.yourdomain.com`
- `MONGODB_URI=mongodb+srv://...` (or local `mongodb://127.0.0.1:27017/gst_ply_erp`)
- `JWT_SECRET=<64-char hex output from openssl>`
- `SEED_ADMIN_PASSWORD=<strong password>`
- `FOURISE_ADMIN_PASSWORD=<strong superadmin password>`

```bash
nano server/.env
```

(Optional) Edit `client/.env` if your API is hosted on a separate domain:
```bash
nano client/.env
```

## 4. Build Server & Client
```bash
npm run build
```

## 5. Start with PM2
```bash
pm2 start ecosystem.config.cjs --env production
pm2 save
pm2 startup
```
Run the startup command printed by `pm2 startup`, then verify health:
```bash
curl http://127.0.0.1:5000/api/health
```

## 6. Configure Nginx Reverse Proxy & SSL (Optional but Recommended)
```bash
sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/gst-erp
sudo nano /etc/nginx/sites-available/gst-erp   # replace server_name with your domain or VPS IP
sudo ln -s /etc/nginx/sites-available/gst-erp /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```
For HTTPS with Let's Encrypt:
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
```
