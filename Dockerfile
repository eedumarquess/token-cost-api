FROM node:20-alpine AS builder

# Instalar dependências necessárias para o Prisma
RUN apk add --no-cache openssl libc6-compat

WORKDIR /app

# Copiar arquivos de dependências
COPY package.json package-lock.json* ./
COPY prisma ./prisma/

# Instalar dependências
RUN npm ci

# Gerar Prisma Client
RUN npx prisma generate

# Copiar código fonte
COPY . .

# Build TypeScript
RUN npm run build

# Stage de produção
FROM node:20-alpine

# Instalar dependências necessárias para o Prisma
RUN apk add --no-cache openssl libc6-compat

WORKDIR /app

# Copiar apenas dependências de produção
COPY package.json package-lock.json* ./
COPY prisma ./prisma/

RUN npm ci --only=production

# Copiar Prisma Client gerado
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

# Copiar código compilado
COPY --from=builder /app/dist ./dist

# Expor porta
EXPOSE 3001

# Comando para rodar migrations e iniciar app
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]

