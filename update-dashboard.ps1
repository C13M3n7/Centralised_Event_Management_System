# PowerShell script to update user dashboard homepage
$filePath = "C:\Users\teoje\OneDrive\Desktop\COS40005\COS40005_Centralised_Event_Management_System\src\routes\user-dashboard\[userId]\+page_new.svelte"

# Read file
$lines = Get-Content $filePath

# Process each line
$updatedLines = @()
foreach ($line in $lines) {
    # Update file path comment
    $line = $line -replace 'src\\routes\\+page\.svelte', 'src/routes/user-dashboard/[userId]/+page.svelte'
    
    # Update page title
    $line = $line -replace '<title>A Centralized Event Management System</title>', '<title>City Services - User Dashboard</title>'
    
    # Add data prop export after script tag opens (preserve existing imports)
    if ($line -match '^\s*import\s+\{.*from.*dashboardNotificationService') {
        $updatedLines += $line
        $updatedLines += ''
        $updatedLines += '  // Export data from page.ts'
        $updatedLines += '  export let data: { userData: any };'
        continue
    }
    
    #Update imports to include page store
    if ($line -match "import \{ onMount \} from 'svelte';") {
        $line = "  import { onMount } from 'svelte';"
        $updatedLines += $line
        $updatedLines += "  import { page } from '`$app/stores';"
        continue
    }
    
    # Add getPrefixedPath function after userId variable
    if ($line -match '^\s*let userId = ') {
        $updatedLines += $line
        $updatedLines += ''
        $updatedLines += '  // Helper function to prefix routes with user dashboard path'
        $updatedLines += '  function getPrefixedPath(path: string): string {'
        $updatedLines += '    return `/user-dashboard/${userId}${path}`;'
        $updatedLines += '  }'
        continue
    }
    
    # Update hrefs to use getPrefixedPath
    $line = $line -replace 'href="/events"', 'href={getPrefixedPath("/events")}'
    $line = $line -replace 'href="/events/archive"', 'href={getPrefixedPath("/events/archive")}'
    $line = $line -replace 'href="/events\?category=', 'href={getPrefixedPath("/events?category='
    $line = $line -replace 'href="/about"', 'href={getPrefixedPath("/about")}'
    
    # Update gotos to use getPrefixedPath - but be careful with event card clicks
    $line = $line -replace 'await goto\(''/events''\);', 'await goto(getPrefixedPath(''/events''));'
    $line = $line -replace 'await goto\(''/about''\);', 'await goto(getPrefixedPath(''/about''));'
    $line = $line -replace 'await goto\(''/events/archive''\);', 'await goto(getPrefixedPath(''/events/archive''));'
    
    $updatedLines += $line
}

# Write updated content
Set-Content $filePath $updatedLines -Encoding UTF8

Write-Host "User dashboard homepage updated successfully!" -ForegroundColor Green
