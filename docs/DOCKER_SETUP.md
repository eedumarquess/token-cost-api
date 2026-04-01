# Docker Setup

Este documento descreve como executar a Token Cost API usando Docker.

## Estrutura

O `docker-compose.yml` configura 3 serviços:

1. **postgres** - Banco de dados PostgreSQL 16
2. **api** - API Token Cost (porta 3001)
3. **pgadmin** - Interface web para administração do PostgreSQL (porta 5050)

## Comandos

### Buildar e iniciar todos os serviços

```bash
docker-compose up --build
```

### Iniciar serviços em background

```bash
docker-compose up -d
```

### Parar os serviços

```bash
docker-compose down
```

### Ver logs

```bash
# Todos os serviços
docker-compose logs -f

# Apenas a API
docker-compose logs -f api

# Apenas o banco
docker-compose logs -f postgres
```

### Reconstruir apenas a API

```bash
docker-compose up --build api
```

## Acesso aos Serviços

- **API**: http://localhost:3001
- **Health Check**: http://localhost:3001/health
- **PgAdmin**: http://localhost:5050 (admin@admin.com / admin)
- **PostgreSQL**: localhost:5432 (user / password)

## Variáveis de Ambiente

As variáveis de ambiente da API estão configuradas no `docker-compose.yml`:

- `PORT=3001` - Porta da API
- `DATABASE_URL` - String de conexão com PostgreSQL (usando hostname `postgres`)
- `NODE_ENV=production`
- `LOG_LEVEL=info`

## Migrations

As migrations do Prisma são executadas automaticamente quando a API inicia via comando:

```bash
npx prisma migrate deploy && node dist/index.js
```

## Troubleshooting

### API não conecta no banco

- Verifique se o serviço postgres está saudável: `docker-compose ps`
- O healthcheck garante que a API só inicia após o banco estar pronto

### Rebuild completo

Se algo não funcionar, tente um rebuild completo:

```bash
docker-compose down -v  # Remove volumes também
docker-compose up --build
```

### Acessar shell do container

```bash
# API
docker exec -it token-cost-api sh

# PostgreSQL
docker exec -it token-cost-postgres psql -U user -d token_cost_db
```

