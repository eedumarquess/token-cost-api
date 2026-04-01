#!/bin/bash

# Script de teste para POST /v1/cost/estimate
# Uso: ./scripts/test-estimate.sh

BASE_URL="http://localhost:3000"

echo "=== Teste 1: Estimate básico com input_tokens ==="
curl -X POST "${BASE_URL}/v1/cost/estimate" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "model": "gpt-4",
    "document_id": "doc-123",
    "tenant_id": "tenant-123",
    "input_tokens": 1000,
    "expected_output_tokens": 500
  }' | jq .

echo -e "\n=== Teste 2: Estimate com prompt_text ==="
curl -X POST "${BASE_URL}/v1/cost/estimate" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "model": "gpt-4",
    "document_id": "doc-123",
    "tenant_id": "tenant-123",
    "prompt_text": "Este é um prompt de teste para tokenização."
  }' | jq .

echo -e "\n=== Teste 3: Estimate com vision (páginas) ==="
curl -X POST "${BASE_URL}/v1/cost/estimate" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "model": "gpt-4-vision-preview",
    "document_id": "doc-123",
    "tenant_id": "tenant-123",
    "input_tokens": 1000,
    "expected_output_tokens": 500,
    "pages": 5
  }' | jq .

echo -e "\n=== Teste 4: Estimate com retries ==="
curl -X POST "${BASE_URL}/v1/cost/estimate" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "model": "gpt-4",
    "document_id": "doc-123",
    "tenant_id": "tenant-123",
    "input_tokens": 1000,
    "expected_output_tokens": 500,
    "retries_planned": 2
  }' | jq .

echo -e "\n=== Teste 5: Estimate com cache HIT ==="
curl -X POST "${BASE_URL}/v1/cost/estimate" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "model": "gpt-4",
    "document_id": "doc-123",
    "tenant_id": "tenant-123",
    "input_tokens": 1000,
    "expected_output_tokens": 500,
    "cache_status": "HIT"
  }' | jq .

echo -e "\n=== Teste 6: Erro - Modelo não existe ==="
curl -X POST "${BASE_URL}/v1/cost/estimate" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "model": "gpt-nonexistent",
    "document_id": "doc-123",
    "tenant_id": "tenant-123",
    "input_tokens": 1000
  }' | jq .

echo -e "\n=== Teste 7: Erro - Campo faltando ==="
curl -X POST "${BASE_URL}/v1/cost/estimate" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gpt-4",
    "document_id": "doc-123",
    "tenant_id": "tenant-123",
    "input_tokens": 1000
  }' | jq .

echo -e "\n=== Teste 8: Erro - Nem input_tokens nem prompt_text ==="
curl -X POST "${BASE_URL}/v1/cost/estimate" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "model": "gpt-4",
    "document_id": "doc-123",
    "tenant_id": "tenant-123"
  }' | jq .

echo -e "\n=== Teste 9: Estimate completo (todos os campos) ==="
curl -X POST "${BASE_URL}/v1/cost/estimate" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "model": "gpt-4-vision-preview",
    "document_id": "doc-123",
    "tenant_id": "tenant-123",
    "input_tokens": 2000,
    "expected_output_tokens": 1000,
    "pages": 3,
    "images": 2,
    "retries_planned": 1,
    "cache_status": "MISS"
  }' | jq .

echo -e "\n=== Testes concluídos ==="

