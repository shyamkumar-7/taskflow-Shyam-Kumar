# Dockerfile
# We use a multi-stage build here:
#   Stage 1 (builder): install ALL dependencies including dev ones
#   Stage 2 (runtime): copy only what we need to run the app
#
# This keeps the final image small because we do not ship devDependencies

# -----------------------------------------------------------------------
# Stage 1: builder
# -----------------------------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

# copy package files first - Docker caches this layer
# so if we only change src/ files, npm install is not re-run
COPY package*.json ./

# install all dependencies (including dev deps like nodemon)
RUN npm ci

# copy the rest of the source code
COPY . .

# -----------------------------------------------------------------------
# Stage 2: runtime
# -----------------------------------------------------------------------
FROM node:20-alpine AS runtime

WORKDIR /app

# copy only the production dependencies from the builder stage
COPY package*.json ./
RUN npm ci --only=production

# copy our application source code
COPY --from=builder /app/src ./src
COPY --from=builder /app/migrations ./migrations
COPY --from=builder /app/seeds ./seeds

# the app runs on this port inside the container
EXPOSE 8080

# use a non-root user for security - "node" user is built into the node image
USER node

# start the server
CMD ["node", "src/index.js"]
