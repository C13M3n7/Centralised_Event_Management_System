# Quick Reference: Google Forms Auto-Generator

## 🚀 One-Time Setup (10-15 minutes)

1. **Install dependencies:**
   ```powershell
   cd scripts
   pip install -r requirements-forms.txt
   ```

2. **Set up Google Cloud:**
   - Go to: https://console.cloud.google.com/
   - Create new project: "User Testing Forms"
   - Enable "Google Forms API"
   - Create OAuth 2.0 credentials (Desktop app)
   - Download as `credentials.json` → place in `scripts/` folder

3. **Configure OAuth Consent:**
   - Set to "External" and "Testing" mode
   - Add your email as test user

## ▶️ Running the Script

```powershell
cd scripts
python create_google_form.py
```

**First run:** Browser opens for authentication  
**Subsequent runs:** No authentication needed

## 📤 Output

Script creates a complete Google Form with:
- ✅ 9 sections covering all testing scenarios
- ✅ ~120 questions (multiple choice, scales, text)
- ✅ Proper validation and required fields
- ✅ Professional formatting

**You'll receive:**
- 🔗 Edit URL (customize the form)
- 👥 Public URL (share with testers)

## ⚡ Time Saved

- **Manual creation:** 1-2 hours
- **Script runtime:** 30-60 seconds
- **Saved time:** ~90 minutes! 🎉

## 📁 Files Created

```
scripts/
├── credentials.json  ← Your OAuth credentials (in .gitignore)
└── token.json        ← Auth token (in .gitignore)
```

## 🔒 Security

Both `credentials.json` and `token.json` are automatically ignored by Git.  
**Never commit these files!**

## 🐛 Common Issues

| Problem | Solution |
|---------|----------|
| "Module not found" | Run `pip install -r requirements-forms.txt` |
| "credentials.json not found" | Download OAuth credentials to `scripts/` folder |
| "Permission denied" | Enable Google Forms API in Cloud Console |
| "Access blocked" | Add your email as test user in OAuth consent |

## 📖 Full Documentation

See `SETUP_GOOGLE_FORMS.md` for detailed step-by-step instructions.

---

**Need help?** Check the troubleshooting section in `SETUP_GOOGLE_FORMS.md`
