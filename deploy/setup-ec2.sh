#!/usr/bin/env bash
# Prepara una instancia EC2 nueva (Ubuntu 24.04) UNA sola vez:
# Docker + Compose, 2 GB de swap (compilar las imágenes en una t3.micro/small) y git.
# Uso:  bash deploy/setup-ec2.sh   (luego cierra la sesión SSH y vuelve a entrar)
set -euo pipefail

if ! command -v docker >/dev/null 2>&1; then
  echo "==> Instalando Docker (repositorio oficial)"
  sudo apt-get update -y
  sudo apt-get install -y ca-certificates curl git
  sudo install -m 0755 -d /etc/apt/keyrings
  sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  sudo chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" |
    sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo systemctl enable --now docker
  sudo usermod -aG docker "$USER"
else
  echo "==> Docker ya está instalado"
fi

if ! swapon --show | grep -q /swapfile; then
  echo "==> Creando 2 GB de swap (evita quedarse sin memoria al compilar)"
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo "/swapfile none swap sw 0 0" | sudo tee -a /etc/fstab >/dev/null
else
  echo "==> El swap ya existe"
fi

echo "==> Actualizaciones de seguridad automáticas"
sudo apt-get install -y unattended-upgrades >/dev/null

echo
echo "Listo. Cierra la sesión SSH y vuelve a entrar (para usar docker sin sudo),"
echo "luego ejecuta:  ./deploy/deploy.sh"
