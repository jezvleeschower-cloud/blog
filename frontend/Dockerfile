# 1) Compila la SPA
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# 2) La sirve con nginx, que también reenvía el API al backend (mismo origen, sin CORS)
FROM nginx:1.29-alpine
# La plantilla se procesa con envsubst al arrancar (METRICS_PUBLIC_URL para la CSP)
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
