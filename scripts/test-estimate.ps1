# Script de teste para POST /v1/cost/estimate (PowerShell)
# Uso: .\scripts\test-estimate.ps1

$baseUrl = "http://localhost:3000"

Write-Host "=== Teste 1: Estimate básico com input_tokens ===" -ForegroundColor Cyan
$body1 = @{
    provider = "openai"
    model = "gpt-4"
    document_id = "doc-123"
    tenant_id = "tenant-123"
    input_tokens = 1000
    expected_output_tokens = 500
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri "$baseUrl/v1/cost/estimate" -Method Post -Body $body1 -ContentType "application/json" | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Erro: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Detalhes: $($_.ErrorDetails.Message)" -ForegroundColor Red
    }
}

Write-Host "`n=== Teste 2: Estimate com prompt_text ===" -ForegroundColor Cyan
$body2 = @{
    provider = "openai"
    model = "gpt-4"
    document_id = "doc-123"
    tenant_id = "tenant-123"
    prompt_text = "Este é um prompt de teste para tokenização."
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri "$baseUrl/v1/cost/estimate" -Method Post -Body $body2 -ContentType "application/json" | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Erro: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Detalhes: $($_.ErrorDetails.Message)" -ForegroundColor Red
    }
}

Write-Host "`n=== Teste 3: Estimate com vision (páginas) ===" -ForegroundColor Cyan
$body3 = @{
    provider = "openai"
    model = "gpt-4-vision-preview"
    document_id = "doc-123"
    tenant_id = "tenant-123"
    input_tokens = 1000
    expected_output_tokens = 500
    pages = 5
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri "$baseUrl/v1/cost/estimate" -Method Post -Body $body3 -ContentType "application/json" | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Erro: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Detalhes: $($_.ErrorDetails.Message)" -ForegroundColor Red
    }
}

Write-Host "`n=== Teste 4: Estimate com retries ===" -ForegroundColor Cyan
$body4 = @{
    provider = "openai"
    model = "gpt-4"
    document_id = "doc-123"
    tenant_id = "tenant-123"
    input_tokens = 1000
    expected_output_tokens = 500
    retries_planned = 2
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri "$baseUrl/v1/cost/estimate" -Method Post -Body $body4 -ContentType "application/json" | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Erro: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Detalhes: $($_.ErrorDetails.Message)" -ForegroundColor Red
    }
}

Write-Host "`n=== Teste 5: Estimate com cache HIT ===" -ForegroundColor Cyan
$body5 = @{
    provider = "openai"
    model = "gpt-4"
    document_id = "doc-123"
    tenant_id = "tenant-123"
    input_tokens = 1000
    expected_output_tokens = 500
    cache_status = "HIT"
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri "$baseUrl/v1/cost/estimate" -Method Post -Body $body5 -ContentType "application/json" | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Erro: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Detalhes: $($_.ErrorDetails.Message)" -ForegroundColor Red
    }
}

Write-Host "`n=== Teste 6: Erro - Modelo não existe ===" -ForegroundColor Yellow
$body6 = @{
    provider = "openai"
    model = "gpt-nonexistent"
    document_id = "doc-123"
    tenant_id = "tenant-123"
    input_tokens = 1000
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri "$baseUrl/v1/cost/estimate" -Method Post -Body $body6 -ContentType "application/json" | ConvertTo-Json -Depth 10
} catch {
    $errorResponse = $_.ErrorDetails.Message | ConvertFrom-Json
    Write-Host "Erro esperado: $($errorResponse | ConvertTo-Json -Compress)" -ForegroundColor Yellow
    if ($_.Exception.Response) {
        Write-Host "Status: $($_.Exception.Response.StatusCode.value__) - $($_.Exception.Response.StatusDescription)" -ForegroundColor Yellow
    }
}

Write-Host "`n=== Teste 7: Erro - Campo faltando ===" -ForegroundColor Yellow
$body7 = @{
    model = "gpt-4"
    document_id = "doc-123"
    tenant_id = "tenant-123"
    input_tokens = 1000
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri "$baseUrl/v1/cost/estimate" -Method Post -Body $body7 -ContentType "application/json" | ConvertTo-Json -Depth 10
} catch {
    $errorResponse = $_.ErrorDetails.Message | ConvertFrom-Json
    Write-Host "Erro esperado: $($errorResponse | ConvertTo-Json -Compress)" -ForegroundColor Yellow
    if ($_.Exception.Response) {
        Write-Host "Status: $($_.Exception.Response.StatusCode.value__) - $($_.Exception.Response.StatusDescription)" -ForegroundColor Yellow
    }
}

Write-Host "`n=== Teste 8: Erro - Nem input_tokens nem prompt_text ===" -ForegroundColor Yellow
$body8 = @{
    provider = "openai"
    model = "gpt-4"
    document_id = "doc-123"
    tenant_id = "tenant-123"
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri "$baseUrl/v1/cost/estimate" -Method Post -Body $body8 -ContentType "application/json" | ConvertTo-Json -Depth 10
} catch {
    $errorResponse = $_.ErrorDetails.Message | ConvertFrom-Json
    Write-Host "Erro esperado: $($errorResponse | ConvertTo-Json -Compress)" -ForegroundColor Yellow
    if ($_.Exception.Response) {
        Write-Host "Status: $($_.Exception.Response.StatusCode.value__) - $($_.Exception.Response.StatusDescription)" -ForegroundColor Yellow
    }
}

Write-Host "`n=== Teste 9: Estimate completo (todos os campos) ===" -ForegroundColor Cyan
$body9 = @{
    provider = "openai"
    model = "gpt-4-vision-preview"
    document_id = "doc-123"
    tenant_id = "tenant-123"
    input_tokens = 2000
    expected_output_tokens = 1000
    pages = 3
    images = 2
    retries_planned = 1
    cache_status = "MISS"
} | ConvertTo-Json

try {
    Invoke-RestMethod -Uri "$baseUrl/v1/cost/estimate" -Method Post -Body $body9 -ContentType "application/json" | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Erro: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Detalhes: $($_.ErrorDetails.Message)" -ForegroundColor Red
    }
}

Write-Host "`n=== Testes concluídos ===" -ForegroundColor Green

