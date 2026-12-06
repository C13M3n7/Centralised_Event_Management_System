# Email Validation Tests for F&B Payment

## Configuration
- `REQUIRE_GMAIL_ONLY` constant in `+page.svelte` controls Gmail-only enforcement
- Set to `true` to enforce Gmail addresses only
- Set to `false` to allow any valid email format

## Gmail-Only Validation Regex
```javascript
const gmailRegex = /^[a-zA-Z0-9._-]+@gmail\.com$/i;
```

### Valid Gmail Addresses (when REQUIRE_GMAIL_ONLY = true)
✅ `user@gmail.com`
✅ `john.doe@gmail.com`
✅ `test_user123@gmail.com`
✅ `name-with-dash@gmail.com`
✅ `USER@GMAIL.COM` (case-insensitive)

### Invalid Addresses (when REQUIRE_GMAIL_ONLY = true)
❌ `user@yahoo.com` - Not Gmail domain
❌ `user@hotmail.com` - Not Gmail domain
❌ `user@outlook.com` - Not Gmail domain
❌ `user@gmail.co` - Wrong TLD
❌ `user@gmailcom` - Missing dot
❌ `user@gmail..com` - Double dot
❌ `@gmail.com` - Missing username
❌ `user@` - Missing domain
❌ `usergmail.com` - Missing @

## General Email Validation Regex (when REQUIRE_GMAIL_ONLY = false)
```javascript
const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
```

### Valid Email Addresses (when REQUIRE_GMAIL_ONLY = false)
✅ `user@gmail.com`
✅ `user@yahoo.com`
✅ `user@company.com`
✅ `user@subdomain.company.co.uk`
✅ `first.last@example.org`

### Invalid Addresses (both modes)
❌ `plaintext` - No @ symbol
❌ `@example.com` - Missing username
❌ `user@` - Missing domain
❌ `user @example.com` - Space in username
❌ `user@exam ple.com` - Space in domain

## Implementation Details

### Frontend Validation
1. **Real-time validation** - Triggers on `input` and `blur` events
2. **Visual feedback** - Red border for invalid, green border for valid
3. **Error messages** - Clear explanation of what's wrong
4. **Success indicator** - Checkmark icon when email is valid

### Backend Validation
Located in `src/lib/billplz.js` - validates email format before creating bill:
```javascript
const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
if (!emailRegex.test(paymentData.email)) {
  throw new Error('Invalid email format. Please provide a valid email address.');
}
```

## Testing Checklist

### Manual Testing Steps
1. Navigate to E-order → Add items to cart → Proceed to payment
2. Select BillPlz payment method
3. Test valid Gmail addresses (should show green checkmark)
4. Test invalid Gmail addresses (should show red error with message)
5. Test non-Gmail addresses if allowed (should validate based on config)
6. Try to submit with invalid email (should block submission)
7. Submit with valid Gmail address (should proceed to Billplz)

### Expected Behavior
- **With REQUIRE_GMAIL_ONLY = true:**
  - Blue info banner appears: "Gmail Required"
  - Email label shows "(Gmail only)"
  - Placeholder text: "yourname@gmail.com"
  - Only @gmail.com addresses pass validation
  - Clear error message for non-Gmail addresses

- **With REQUIRE_GMAIL_ONLY = false:**
  - No Gmail banner appears
  - Standard email label
  - Placeholder text: "user@gmail.com"
  - Any valid email format accepted

## Error Messages

### Real-time Validation Error
"Only Gmail addresses (@gmail.com) are accepted for food & beverage payments"

### Submission Error
"Only Gmail addresses (@gmail.com) are accepted for food & beverage payments. Please use your Gmail account."

### Backend Error (if validation bypassed)
"Invalid email format. Please provide a valid email address."

## How to Toggle Gmail Requirement

In `src/routes/fnb-payment/+page.svelte`, line ~25:
```javascript
// Set to false to allow any valid email
const REQUIRE_GMAIL_ONLY = true;
```

Change to `false` to disable Gmail-only enforcement and accept any valid email address.
