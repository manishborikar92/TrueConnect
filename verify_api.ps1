# TrueConnect API End-to-End Verification Script
$ErrorActionPreference = "Stop"

$baseUrl = "http://127.0.0.1:8000/api"
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "STARTING TRUECONNECT API VERIFICATION" -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan

# 1. Test Login
Write-Host "`n1. Testing POST /api/login with seeded user..." -ForegroundColor Yellow
$loginBody = @{
    email = "manish@trueconnect.com"
    password = "password"
} | ConvertTo-Json

try {
    $loginResponse = Invoke-RestMethod -Uri "$baseUrl/login" -Method Post -Body $loginBody -ContentType "application/json"
    $token = $loginResponse.access_token
    $userName = $loginResponse.user.name
    Write-Host "SUCCESS: Logged in as $userName" -ForegroundColor Green
    Write-Host "Token: Bearer $token" -ForegroundColor DarkGray
} catch {
    Write-Host "FAILED to log in: $_" -ForegroundColor Red
    Exit 1
}

$headers = @{
    Authorization = "Bearer $token"
}

# 2. Test GET /api/me
Write-Host "`n2. Testing GET /api/me (Auth Check)..." -ForegroundColor Yellow
try {
    $meResponse = Invoke-RestMethod -Uri "$baseUrl/me" -Method Get -Headers $headers
    $meName = $meResponse.user.name
    Write-Host "SUCCESS: Authenticated user is $meName" -ForegroundColor Green
} catch {
    Write-Host "FAILED GET /api/me: $_" -ForegroundColor Red
    Exit 1
}

# 3. Test POST /api/posts (Creating a new authentic post)
Write-Host "`n3. Testing POST /api/posts (Creating raw post)..." -ForegroundColor Yellow
$postBody1 = @{
    content = "Coding in PowerShell to verify the TrueConnect backend. Raw and unfiltered test."
    is_polished = $false
} | ConvertTo-Json

try {
    $postResponse1 = Invoke-RestMethod -Uri "$baseUrl/posts" -Method Post -Body $postBody1 -ContentType "application/json" -Headers $headers
    $postId1 = $postResponse1.id
    $authScore1 = $postResponse1.authenticity_score
    Write-Host "SUCCESS: Created raw post (ID: $postId1) with Authenticity Score: $authScore1" -ForegroundColor Green
} catch {
    Write-Host "FAILED POST /api/posts: $_" -ForegroundColor Red
    Exit 1
}

# 4. Test POST /api/posts (Creating a polished hyped post)
Write-Host "`n4. Testing POST /api/posts (Creating polished hyped post)..." -ForegroundColor Yellow
$postBody2 = @{
    content = "I am extremely excited and humbled to announce our next-level launch. Blessed synergy!"
    is_polished = $true
} | ConvertTo-Json

try {
    $postResponse2 = Invoke-RestMethod -Uri "$baseUrl/posts" -Method Post -Body $postBody2 -ContentType "application/json" -Headers $headers
    $postId2 = $postResponse2.id
    $authScore2 = $postResponse2.authenticity_score
    Write-Host "SUCCESS: Created polished post (ID: $postId2) with Authenticity Score: $authScore2 (Expected penalty!)" -ForegroundColor Green
} catch {
    Write-Host "FAILED POST /api/posts: $_" -ForegroundColor Red
    Exit 1
}

# 5. Test POST /api/interactions (Logging a view and reaction)
Write-Host "`n5. Testing POST /api/interactions (Logging reaction)..." -ForegroundColor Yellow
$interactionBody = @{
    post_id = $postId1
    type = "reaction"
    value = "love"
} | ConvertTo-Json

try {
    $interactionResponse = Invoke-RestMethod -Uri "$baseUrl/interactions" -Method Post -Body $interactionBody -ContentType "application/json" -Headers $headers
    Write-Host "SUCCESS: Logged reaction interaction on post $postId1" -ForegroundColor Green
} catch {
    Write-Host "FAILED POST /api/interactions: $_" -ForegroundColor Red
    Exit 1
}

# 6. Test GET /api/feed (Fetching ranked feed)
Write-Host "`n6. Testing GET /api/feed (Ranked Feed Retrieval)..." -ForegroundColor Yellow
try {
    $feedResponse = Invoke-RestMethod -Uri "$baseUrl/feed" -Method Get -Headers $headers
    $totalPosts = $feedResponse.total
    $firstPostRank = $feedResponse.data[0].ranking_score
    $firstPostAuthor = $feedResponse.data[0].author.name
    Write-Host "SUCCESS: Retrieved $totalPosts posts in feed." -ForegroundColor Green
    Write-Host "Top post ranked score: $firstPostRank by $firstPostAuthor" -ForegroundColor Green
} catch {
    Write-Host "FAILED GET /api/feed: $_" -ForegroundColor Red
    Exit 1
}

# 7. Test GET /api/search (Semantic Search query)
Write-Host "`n7. Testing GET /api/search (Semantic Search for 'PowerShell')..." -ForegroundColor Yellow
try {
    $searchResponse = Invoke-RestMethod -Uri "$baseUrl/search?q=PowerShell" -Method Get -Headers $headers
    $topResultContent = $searchResponse.results[0].content
    $topResultSimilarity = $searchResponse.results[0].similarity
    Write-Host "SUCCESS: Top search match content: '$topResultContent'" -ForegroundColor Green
    Write-Host "Similarity score: $topResultSimilarity" -ForegroundColor Green
} catch {
    Write-Host "FAILED GET /api/search: $_" -ForegroundColor Red
    Exit 1
}

# 8. Test Logout
Write-Host "`n8. Testing POST /api/logout..." -ForegroundColor Yellow
try {
    $logoutResponse = Invoke-RestMethod -Uri "$baseUrl/logout" -Method Post -Headers $headers
    Write-Host "SUCCESS: Logged out and revoked token." -ForegroundColor Green
} catch {
    Write-Host "FAILED POST /api/logout: $_" -ForegroundColor Red
    Exit 1
}

Write-Host "`n=============================================" -ForegroundColor Cyan
Write-Host "ALL API ENDPOINTS VERIFIED SUCCESSFULLY!" -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan
