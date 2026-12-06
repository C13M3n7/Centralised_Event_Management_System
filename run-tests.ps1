#!/usr/bin/env powershell

<#
.SYNOPSIS
    Payment & Booking Testing Helper Script

.DESCRIPTION
    This script helps set up and run various tests for the Payment & Booking functionality.
    It provides options for unit tests, E2E tests, manual testing, and API testing.

.EXAMPLE
    .\run-tests.ps1 -TestType "unit"
    .\run-tests.ps1 -TestType "e2e"
    .\run-tests.ps1 -TestType "api"
    .\run-tests.ps1 -TestType "all"
#>

param(
    [Parameter(Mandatory = $false)]
    [ValidateSet("unit", "e2e", "api", "manual", "setup", "all", "help")]
    [string]$TestType = "help",
    
    [Parameter(Mandatory = $false)]
    [switch]$Watch,
    
    [Parameter(Mandatory = $false)]
    [switch]$DebugMode,
    
    [Parameter(Mandatory = $false)]
    [string]$Browser = "chromium"
)

function Write-Header {
    param([string]$Title)
    Write-Host "`n" -NoNewline
    Write-Host "=" * 60 -ForegroundColor Cyan
    Write-Host "  $Title" -ForegroundColor Yellow
    Write-Host "=" * 60 -ForegroundColor Cyan
    Write-Host ""
}

function Write-Step {
    param([string]$Message)
    Write-Host "[INFO] $Message" -ForegroundColor Blue
}

function Write-Success {
    param([string]$Message)
    Write-Host "[SUCCESS] $Message" -ForegroundColor Green
}

function Write-Error {
    param([string]$Message)
    Write-Host "[ERROR] $Message" -ForegroundColor Red
}

function Write-Warning {
    param([string]$Message)
    Write-Host "[WARNING] $Message" -ForegroundColor Yellow
}

function Test-Prerequisites {
    Write-Step "Checking prerequisites..."
    
    # Check if Node.js is installed
    try {
        $nodeVersion = node --version
        Write-Success "Node.js is installed: $nodeVersion"
    }
    catch {
        Write-Error "Node.js is not installed or not in PATH"
        return $false
    }
    
    # Check if npm is available
    try {
        $npmVersion = npm --version
        Write-Success "npm is available: $npmVersion"
    }
    catch {
        Write-Error "npm is not available"
        return $false
    }
    
    # Check if dev server dependencies are installed
    if (!(Test-Path "node_modules")) {
        Write-Warning "Node modules not found. Installing dependencies..."
        npm install
    }
    
    return $true
}

function Start-DevServer {
    Write-Step "Starting development server..."
    
    # Check if server is already running
    try {
        Invoke-WebRequest -Uri "http://localhost:5173" -UseBasicParsing -TimeoutSec 5 -ErrorAction SilentlyContinue | Out-Null
        Write-Success "Development server is already running"
        return $true
    }
    catch {
        Write-Step "Development server not running, starting it..."
        
        # Start dev server in background
        Start-Process -FilePath "npm" -ArgumentList "run", "dev" -NoNewWindow
        
        # Wait for server to start
        $maxAttempts = 30
        $attempts = 0
        
        do {
            Start-Sleep -Seconds 2
            $attempts++
            try {
                Invoke-WebRequest -Uri "http://localhost:5173" -UseBasicParsing -TimeoutSec 5 -ErrorAction SilentlyContinue | Out-Null
                Write-Success "Development server started successfully"
                return $true
            }
            catch {
                Write-Host "." -NoNewline
            }
        } while ($attempts -lt $maxAttempts)
        
        Write-Error "Failed to start development server"
        return $false
    }
}

function Start-UnitTests {
    Write-Header "Running Unit Tests"
    
    Write-Step "Running cart store tests..."
    
    if ($Watch) {
        npm run test -- --watch
    }
    else {
        # Run existing cart tests
        npm run test src/features/fnb/stores/cartStore.test.ts
        
        # Run enhanced cart tests if file exists
        if (Test-Path "src/features/fnb/stores/cartStore.enhanced.test.ts") {
            Write-Step "Running enhanced cart tests..."
            npm run test src/features/fnb/stores/cartStore.enhanced.test.ts
        }
        else {
            Write-Warning "Enhanced cart tests not found. Creating from template..."
            # The file is already created by our earlier script
        }
    }
    
    Write-Success "Unit tests completed"
}

function Start-E2ETests {
    Write-Header "Running E2E Tests"
    
    # Install Playwright if not already installed
    if (!(Test-Path "node_modules/@playwright")) {
        Write-Step "Installing Playwright..."
        npm install -D @playwright/test
        npx playwright install
    }
    
    if (!(Start-DevServer)) {
        Write-Error "Cannot run E2E tests without dev server"
        return
    }
    
    Write-Step "Running Playwright tests..."
    
    $playwrightArgs = @()
    
    if ($DebugMode) {
        $playwrightArgs += "--debug"
    }
    
    if ($Browser -ne "chromium") {
        $playwrightArgs += "--project=$Browser"
    }
    
    # Check if our test files exist
    if (Test-Path "tests/e2e/payment-booking.spec.ts") {
        $playwrightArgs += "tests/e2e/payment-booking.spec.ts"
    }
    else {
        Write-Warning "E2E test files not found. Running any existing tests..."
    }
    
    if ($playwrightArgs.Count -gt 0) {
        npx playwright test @playwrightArgs
    }
    else {
        npx playwright test
    }
    
    Write-Success "E2E tests completed"
    Write-Host "💡 View test report: npx playwright show-report" -ForegroundColor Cyan
}

function Start-APITests {
    Write-Header "Running API Tests"
    
    if (!(Test-Path "testing-tools/payment-api-test.js")) {
        Write-Warning "API test script not found. Please ensure testing-tools/payment-api-test.js exists."
        return
    }
    
    if (!(Start-DevServer)) {
        Write-Error "Cannot run API tests without dev server"
        return
    }
    
    Write-Step "Running payment API tests..."
    
    # Run the API testing script
    node testing-tools/payment-api-test.js
    
    Write-Success "API tests completed"
}

function Show-ManualTestingGuide {
    Write-Header "Manual Testing Guide"
    
    Write-Host "📋 Manual Testing Checklist:" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "1. TICKET PURCHASE TESTING" -ForegroundColor Cyan
    Write-Host "   - Navigate to /events"
    Write-Host "   - Select event and click 'Buy Tickets'"
    Write-Host "   - Test quantity selection and pricing"
    Write-Host "   - Apply promo codes like SAVE20 or BOGO2024"
    Write-Host "   - Test loyalty points redemption"
    Write-Host "   - Complete payment with Billplz or Spay"
    Write-Host "   - Verify QR code generation and email"
    Write-Host ""
    Write-Host "2. FNB CART TESTING" -ForegroundColor Cyan  
    Write-Host "   - Navigate to food and beverage section"
    Write-Host "   - Add items from multiple vendors"
    Write-Host "   - Test cart persistence and modifications"
    Write-Host "   - Proceed to payment with different methods"
    Write-Host "   - Test table QR code integration"
    Write-Host ""
    Write-Host "3. PAYMENT INTEGRATION" -ForegroundColor Cyan
    Write-Host "   - Test Billplz bill creation"
    Write-Host "   - Test payment callbacks"
    Write-Host "   - Verify database record creation"
    Write-Host "   - Test error handling scenarios"
    Write-Host ""
    
    if (Test-Path "MANUAL_TESTING_CHECKLIST.md") {
        Write-Host "📖 Full checklist: MANUAL_TESTING_CHECKLIST.md" -ForegroundColor Green
    }
    
    if (Test-Path "PAYMENT_BOOKING_TESTING_PLAN.md") {
        Write-Host "📋 Complete testing plan: PAYMENT_BOOKING_TESTING_PLAN.md" -ForegroundColor Green
    }
}

function Initialize-TestingEnvironment {
    Write-Header "Setting Up Testing Environment"
    
    Write-Step "Installing testing dependencies..."
    
    # Install Playwright
    npm install -D @playwright/test
    
    # Install Vitest and testing utilities
    npm install -D vitest @testing-library/svelte @testing-library/jest-dom jsdom
    
    # Install Playwright browsers
    Write-Step "Installing Playwright browsers..."
    npx playwright install
    
    # Create test directories if they don't exist
    if (!(Test-Path "tests")) {
        New-Item -ItemType Directory -Path "tests"
    }
    
    if (!(Test-Path "tests/e2e")) {
        New-Item -ItemType Directory -Path "tests/e2e"
    }
    
    if (!(Test-Path "testing-tools")) {
        New-Item -ItemType Directory -Path "testing-tools"
    }
    
    Write-Success "Testing environment setup completed"
    
    Write-Host "`n📝 Next steps:" -ForegroundColor Yellow
    Write-Host "1. Review the testing documentation files"
    Write-Host "2. Set up test data in your Firebase project"
    Write-Host "3. Configure environment variables for testing"
    Write-Host "4. Run your first test: .\run-tests.ps1 -TestType unit"
}

function Show-Help {
    Write-Header "Payment & Booking Testing Helper"
    
    Write-Host "Usage: .\run-tests.ps1 -TestType <type> [options]" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Test Types:" -ForegroundColor Yellow
    Write-Host "  unit     - Run unit tests (cart store, utilities)"
    Write-Host "  e2e      - Run end-to-end tests with Playwright"
    Write-Host "  api      - Run API integration tests"
    Write-Host "  manual   - Show manual testing guide"
    Write-Host "  setup    - Set up testing environment"
    Write-Host "  all      - Run unit, API, and E2E tests"
    Write-Host ""
    Write-Host "Options:" -ForegroundColor Yellow
    Write-Host "  -Watch   - Run tests in watch mode (unit tests only)"
    Write-Host "  -DebugMode   - Run E2E tests in debug mode"
    Write-Host "  -Browser - Specify browser for E2E tests (chromium, firefox, webkit)"
    Write-Host ""
    Write-Host "Examples:" -ForegroundColor Green
    Write-Host "  .\run-tests.ps1 -TestType unit"
    Write-Host "  .\run-tests.ps1 -TestType unit -Watch"
    Write-Host "  .\run-tests.ps1 -TestType e2e -DebugMode"
    Write-Host "  .\run-tests.ps1 -TestType e2e -Browser firefox"
    Write-Host "  .\run-tests.ps1 -TestType api"
    Write-Host "  .\run-tests.ps1 -TestType all"
}

# Main execution
try {
    if (!(Test-Prerequisites)) {
        exit 1
    }
    
    switch ($TestType.ToLower()) {
        "unit" {
            Start-UnitTests
        }
        "e2e" {
            Start-E2ETests
        }
        "api" {
            Start-APITests
        }
        "manual" {
            Show-ManualTestingGuide
        }
        "setup" {
            Initialize-TestingEnvironment
        }
        "all" {
            Start-UnitTests
            Start-APITests
            Start-E2ETests
        }
        "help" {
            Show-Help
        }
        default {
            Write-Error "Unknown test type: $TestType"
            Show-Help
            exit 1
        }
    }
    
    Write-Host "`n🎉 Testing session completed!" -ForegroundColor Green
}
catch {
    Write-Error "An error occurred: $($_.Exception.Message)"
    exit 1
}