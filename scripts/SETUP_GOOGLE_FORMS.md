# Google Forms Auto-Generator - Setup Guide

## 🚀 Quick Start

This script automatically creates your complete user testing feedback form using the Google Forms API, saving you hours of manual work!

---

## 📋 Prerequisites

1. **Google Account** with access to Google Forms
2. **Python 3.7+** installed on your system
3. **Google Cloud Project** (we'll create this)

---

## 🔧 Setup Instructions

### Step 1: Install Required Python Packages

Open PowerShell in the `scripts` folder and run:

```powershell
pip install -r requirements-forms.txt
```

This installs:
- `google-auth` - Authentication library
- `google-auth-oauthlib` - OAuth flow handling
- `google-auth-httplib2` - HTTP library for API calls
- `google-api-python-client` - Google Forms API client

---

### Step 2: Enable Google Forms API

1. **Go to Google Cloud Console:**
   - Visit: https://console.cloud.google.com/

2. **Create a New Project (or select existing):**
   - Click "Select a project" at the top
   - Click "NEW PROJECT"
   - Name it: `User Testing Forms`
   - Click "CREATE"

3. **Enable Google Forms API:**
   - In the search bar, type "Google Forms API"
   - Click on "Google Forms API"
   - Click "ENABLE"

4. **Wait for activation** (takes ~1 minute)

---

### Step 3: Create OAuth 2.0 Credentials

1. **Go to Credentials Page:**
   - In Google Cloud Console, navigate to "APIs & Services" → "Credentials"
   - Or visit: https://console.cloud.google.com/apis/credentials

2. **Configure OAuth Consent Screen:**
   - Click "CONFIGURE CONSENT SCREEN"
   - Select "External" (unless you have Google Workspace)
   - Click "CREATE"
   
   **Fill in required fields:**
   - App name: `User Testing Form Generator`
   - User support email: Your email
   - Developer contact: Your email
   - Click "SAVE AND CONTINUE"
   
   **Scopes page:**
   - Click "SAVE AND CONTINUE" (no changes needed)
   
   **Test users:**
   - Click "+ ADD USERS"
   - Add your Google email address
   - Click "SAVE AND CONTINUE"
   
   - Click "BACK TO DASHBOARD"

3. **Create OAuth Client ID:**
   - Click "CREATE CREDENTIALS" → "OAuth client ID"
   - Application type: "Desktop app"
   - Name: `Forms Generator Desktop`
   - Click "CREATE"
   - Click "OK" on the popup

4. **Download Credentials:**
   - Find your new OAuth 2.0 Client ID in the list
   - Click the **download icon** (⬇️) on the right
   - Save the file as `credentials.json`
   - **IMPORTANT:** Move `credentials.json` to the `scripts` folder

---

### Step 4: Run the Script

1. **Open PowerShell** in the `scripts` folder:
   ```powershell
   cd C:\Users\teoje\OneDrive\Desktop\COS40005\COS40005_Centralised_Event_Management_System\scripts
   ```

2. **Run the script:**
   ```powershell
   python create_google_form.py
   ```

3. **Authenticate (first time only):**
   - A browser window will open automatically
   - Log in with your Google account
   - Click "Continue" when warned about unverified app
   - Click "Continue" again to grant permissions
   - You should see "The authentication flow has completed"
   - Close the browser tab

4. **Wait for completion:**
   - The script will create the form section by section
   - Progress will be shown in the terminal
   - Takes about 30-60 seconds

5. **Get your form URLs:**
   - The script will output:
     - ✅ Form ID
     - 🔗 Edit URL (to customize the form)
     - 👥 Public URL (to share with testers)

---

## 📁 File Structure After Setup

```
scripts/
├── create_google_form.py       # The main script
├── requirements-forms.txt       # Python dependencies
├── SETUP_GOOGLE_FORMS.md       # This file
├── credentials.json             # ⚠️ OAuth credentials (DO NOT COMMIT)
└── token.json                   # ⚠️ Auth token (created after first run, DO NOT COMMIT)
```

---

## 🎯 What Happens Next?

Once the script completes:

1. **Open the Edit URL** provided by the script
2. **Customize** (optional):
   - Update the testing URL in Section 1
   - Change theme colors
   - Add header image
   - Configure form settings

3. **Test the form yourself:**
   - Click "Preview" (eye icon) in Google Forms
   - Go through the entire form
   - Make sure everything looks good

4. **Configure Settings:**
   - Click "Settings" (gear icon)
   - ✅ Enable "Limit to 1 response" (if collecting emails)
   - ✅ Enable "Show progress bar"
   - Configure email collection (optional)

5. **Share with testers:**
   - Click "Send" button
   - Copy the link
   - Distribute to your test users!

---

## ⚠️ Important Security Notes

1. **DO NOT commit `credentials.json` or `token.json` to Git**
   - These files contain sensitive authentication data
   - Add them to `.gitignore` (already done if using provided gitignore)

2. **Keep your credentials private:**
   - Don't share these files
   - Don't post them online
   - Don't email them

3. **Token expires after use:**
   - `token.json` is created after first authentication
   - If you get authentication errors, delete `token.json` and re-run
   - You'll need to authenticate again

---

## 🐛 Troubleshooting

### Error: "ModuleNotFoundError: No module named 'google'"
**Solution:** Run `pip install -r requirements-forms.txt`

### Error: "credentials.json not found"
**Solution:** Make sure you downloaded OAuth credentials and placed them in the `scripts` folder

### Error: "The caller does not have permission"
**Solution:** 
1. Make sure you enabled Google Forms API in Google Cloud Console
2. Wait 1-2 minutes after enabling
3. Try again

### Error: "Access blocked: User Testing Form Generator has not completed the Google verification process"
**Solution:** 
1. Go back to OAuth consent screen in Google Cloud Console
2. Make sure you're in "Testing" mode (not "Production")
3. Add your email as a test user
4. Try authenticating again

### Browser doesn't open for authentication
**Solution:**
1. Check the terminal for a URL
2. Copy and paste the URL manually into your browser
3. Complete authentication
4. Copy the authorization code back to the terminal if prompted

### Form creation stops partway through
**Solution:**
1. Check your internet connection
2. The script has built-in error handling
3. If it fails, you can run it again (it creates a new form)

---

## 🔄 Running Again

If you need to create another form:

1. Simply run the script again:
   ```powershell
   python create_google_form.py
   ```

2. **No re-authentication needed** (unless you deleted `token.json`)

3. Each run creates a **new form** with a unique ID

---

## 🎨 Customization Tips

After the form is created, you can:

1. **Add branding:**
   - Click "Customize theme" (palette icon)
   - Upload header image
   - Choose brand colors
   - Select fonts

2. **Configure validation:**
   - Click on questions
   - Add response validation
   - Set character limits for text answers

3. **Set up conditional logic:**
   - Click "⋮" on a question
   - "Go to section based on answer"
   - Create skip logic

4. **Add collaborators:**
   - Click "⋮" (more options) → "Add collaborators"
   - Share edit access with team members

---

## 📊 Analyzing Results

Once testers complete the form:

1. **View responses:**
   - Go to the "Responses" tab in Google Forms
   - See summary charts
   - View individual responses

2. **Export to spreadsheet:**
   - Click the spreadsheet icon in "Responses" tab
   - Creates a Google Sheet with all data
   - Perfect for detailed analysis

3. **Download as CSV:**
   - Open the Google Sheet
   - File → Download → CSV
   - Analyze in Excel or other tools

---

## 🆘 Need Help?

- **Google Forms API Documentation:** https://developers.google.com/forms/api
- **OAuth 2.0 Setup Guide:** https://developers.google.com/identity/protocols/oauth2
- **Python Client Library:** https://github.com/googleapis/google-api-python-client

---

## ✅ Quick Checklist

Before running the script, make sure:

- [ ] Python 3.7+ is installed
- [ ] Installed packages from `requirements-forms.txt`
- [ ] Created Google Cloud project
- [ ] Enabled Google Forms API
- [ ] Created OAuth 2.0 credentials
- [ ] Downloaded `credentials.json` to `scripts` folder
- [ ] Added your email as a test user in OAuth consent screen

---

**Ready to go? Run:** `python create_google_form.py` 🚀

**Estimated setup time:** 10-15 minutes (first time only)  
**Estimated script runtime:** 30-60 seconds  
**Time saved:** 1-2 hours of manual form creation! 🎉
