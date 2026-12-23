FROM node:22-slim
WORKDIR /studio
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p /data && chown node:node /data
ENV HOST=0.0.0.0 STUDIO_DATA=/data
USER node
VOLUME /data
EXPOSE 4140
CMD ["node", "server/index.js"]
