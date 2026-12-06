FROM node:26-alpine AS build
WORKDIR /src
COPY v3/package.json v3/package-lock.json ./
RUN npm ci
COPY v3/ ./
RUN npm run build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
