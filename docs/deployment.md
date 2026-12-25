# Deployment on Azure

One Ubuntu virtual machine runs the same three containers used locally. Only the web server is open to
the internet: it serves the frontend, sends `/api` to the API and manages the HTTPS certificate. The API
and MySQL only listen inside the server.

```mermaid
flowchart LR
    B[Browser] -->|"HTTPS 443"| C["Caddy: frontend and proxy"]
    C -->|"/api"| A[API]
    A --> D[(MySQL 8.4)]
```

## Why Azure and a single machine

The plan was Railway, but it blocked the new account and asked for a paid plan. Azure is also allowed by
the challenge and has a student offer. Since the application already ran in containers, only the place
where they run had to change.

The trade-off is that everything stops if the machine stops. That is acceptable for this challenge. A
production system would use a managed database with backups.

## First deployment

1. Create a virtual machine with Ubuntu 24.04 and SSH key access. Paste
   [`deploy/cloud-init.yml`](../deploy/cloud-init.yml) into **Custom data**, which installs Docker.
2. Open ports 80 and 443 to everyone, and port 22 only to your own IP address.
3. Give the public IP address a DNS name label. The result looks like
   `name.region.cloudapp.azure.com`.
4. Connect with SSH and run:

```bash
cloud-init status --wait
git clone https://github.com/leonardoplox2/maintenance-tickets.git
cd maintenance-tickets
sudo ./deploy/deploy.sh name.region.cloudapp.azure.com
```

The script creates `.env` with a random database password that never leaves the server, builds the images
and starts everything. The tables, stored procedures and seed data are installed when the API starts.

## Updates

```bash
cd maintenance-tickets
git pull
sudo ./deploy/deploy.sh
```

Tickets are kept, because MySQL stores them in a Docker volume.
