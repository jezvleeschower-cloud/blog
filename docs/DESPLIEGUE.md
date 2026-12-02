# Despliegue en AWS EC2

Resultado: el blog en `https://<tu-ip-con-guiones>.sslip.io` (HTTPS real, sin comprar dominio) o en tu
propio dominio. Todo corre en **una instancia EC2** con Docker; solo se abren los puertos 80 y 443.

```
Internet ──443/80──► Caddy (HTTPS automático)
                        └─► nginx (SPA + CSP) ──► FastAPI ──► PostgreSQL
                                 │                   ├─► static-sites-generator
                                 └─ /v1/collect ─────┴─► metrics-navigation ──► MongoDB
```

Base de datos, backend y servicios del profesor **no** son accesibles desde internet.

---

## 1. Crear la instancia (consola de AWS)

> Con **AWS Academy / Learner Lab**: pulsa *Start Lab*, espera el círculo verde y abre *AWS*.
> El par de claves ya existe (`vockey`); descarga `labsuser.pem` desde *AWS Details → Download PEM*.

EC2 → **Launch instance**:

| Campo | Valor |
|---|---|
| Name | `blog` |
| AMI | **Ubuntu Server 24.04 LTS** (x86_64) |
| Instance type | **t3.small** (2 GB). `t3.micro` funciona pero compila más lento |
| Key pair | `vockey` (Learner Lab) o crea uno nuevo y descarga el `.pem` |
| Network → Security group | Crear uno nuevo con estas reglas de entrada: |
| | SSH · TCP 22 · **My IP** |
| | HTTP · TCP 80 · 0.0.0.0/0 |
| | HTTPS · TCP 443 · 0.0.0.0/0 |
| Storage | **20 GiB gp3** |

Pulsa **Launch instance**.

### IP fija (Elastic IP) — importante
El dominio `sslip.io` se arma con la IP pública. Sin IP fija, la IP **cambia** cada vez que la instancia se
detiene (en Learner Lab, al terminar cada sesión) y el sitio y su certificado dejan de funcionar.

EC2 → **Elastic IPs** → *Allocate Elastic IP address* → *Allocate* → *Actions → Associate Elastic IP address*
→ elige la instancia `blog` → *Associate*. Anota esa IP (ejemplo: `3.91.20.5`).

## 2. Conectarse por SSH (PowerShell en tu PC)

```powershell
icacls "$HOME\Downloads\labsuser.pem" /inheritance:r /grant:r "$($env:USERNAME):(R)"
```

```powershell
ssh -i "$HOME\Downloads\labsuser.pem" ubuntu@3.91.20.5
```

(Cambia la ruta del `.pem` y la IP por las tuyas. Responde `yes` la primera vez.)

## 3. Preparar el servidor (una sola vez)

Ya dentro del servidor:

```bash
git clone https://github.com/jezvleeschower-cloud/blog.git
cd blog
bash deploy/setup-ec2.sh
exit
```

Instala Docker, crea 2 GB de swap y activa actualizaciones de seguridad. El `exit` es necesario para que el
usuario pueda usar Docker sin `sudo`.

> Si el repositorio es **privado**, `git clone` pedirá usuario y un *Personal Access Token* de GitHub
> (no tu contraseña): GitHub → Settings → Developer settings → Personal access tokens.

## 4. Desplegar

Vuelve a conectarte (paso 2) y ejecuta:

```bash
cd blog
SEED_DEMO=true bash deploy/deploy.sh
```

- La primera vez crea `.env.prod` con **secretos aleatorios** (JWT, base de datos, claves de métricas) y una
  **contraseña de administrador** que se muestra **una sola vez**: guárdala.
- Clona los dos repositorios del profesor en `services/`, registra el dominio en el servicio de métricas y
  construye y levanta todo (la primera vez tarda 5–10 minutos).
- `SEED_DEMO=true` carga contenido de ejemplo; quítalo si no lo quieres.
- Para usar tu propio correo de administrador: `ADMIN_EMAIL=tu@correo.com SEED_DEMO=true bash deploy/deploy.sh`.

Al terminar muestra la dirección, por ejemplo:

```
Sitio:  https://3-91-20-5.sslip.io
Panel:  https://3-91-20-5.sslip.io/panel
```

El certificado HTTPS se obtiene solo en 1–2 minutos.

### Dominio propio (opcional)
Crea un registro **A** de `blog.midominio.com` → tu Elastic IP y despliega con
`SITE_DOMAIN=blog.midominio.com bash deploy/deploy.sh` (antes de crear `.env.prod`; si ya existe, ver
“Cambiar el dominio”).

## 5. Operación

| Tarea | Comando (en el servidor, dentro de `blog/`) |
|---|---|
| Actualizar tras subir cambios a GitHub | `git pull && bash deploy/deploy.sh` |
| Ver estado | `docker compose -f docker-compose.prod.yml --env-file .env.prod ps` |
| Ver logs | `docker compose -f docker-compose.prod.yml --env-file .env.prod logs -f backend` (o `caddy`, `frontend`…) |
| Respaldo de la base de datos | `docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres pg_dump -U blog blog > respaldo-$(date +%F).sql` |
| Reiniciar todo | `docker compose -f docker-compose.prod.yml --env-file .env.prod restart` |

Los contenedores se reinician solos si la instancia se reinicia.

### Cambiar el dominio
**No borres `.env.prod`**: contiene la contraseña con la que se creó la base de datos. Edita en él
`SITE_DOMAIN`, `PUBLIC_ORIGIN`, `CORS_ORIGINS` y `METRICS_PUBLIC_URL` y vuelve a ejecutar `bash deploy/deploy.sh`.

## 6. Solución de problemas

| Síntoma | Causa probable |
|---|---|
| El navegador no carga nada | Faltan las reglas 80/443 en el *security group*, o la instancia está detenida |
| Aviso de certificado / `ERR_SSL` | Caddy aún lo está pidiendo (espera 2 min) o el dominio no apunta a la IP: `logs -f caddy` |
| El sitio dejó de funcionar tras reiniciar el laboratorio | La IP cambió: asocia una **Elastic IP** (paso 1) y cambia el dominio |
| `deploy.sh` dice “El backend no arrancó” | Muestra el error; con `ENVIRONMENT=production` el backend se niega a arrancar con secretos débiles o CORS a localhost |
| Compilación muy lenta o `Killed` | Poca memoria: usa `t3.small` y comprueba el swap con `free -h` |

## Costos
Una `t3.small` cuesta del orden de 0.02 USD por hora y la IPv4 pública otro poco; en Learner Lab sale del
crédito del laboratorio. **Detén la instancia** cuando no la necesites (la Elastic IP conserva la dirección).

## Qué protege esta configuración
- Solo 80/443 abiertos; SSH solo desde tu IP.
- HTTPS con renovación automática y HSTS.
- Secretos generados al azar, en `.env.prod` con permisos `600`, fuera de git.
- El backend arranca en modo producción: sin `/docs`, rechaza configuraciones inseguras.
- La IP real del visitante llega al backend (el límite de intentos de login funciona y no se puede
  esquivar enviando un `X-Forwarded-For` falso).
- El servicio de métricas no se expone: el navegador solo alcanza `/v1/collect` a través del mismo dominio.
