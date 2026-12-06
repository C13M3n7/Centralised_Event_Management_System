# Notification Sounds

## Adding Notification Sound

To enable audio notifications for new orders, add an audio file:

1. **Add your notification sound file:**
   - File: `static/sounds/notification.mp3`
   - Format: MP3, WAV, or OGG
   - Duration: 1-3 seconds recommended
   - Volume: Medium (audio will play at 50% volume)

2. **Free Sound Options:**
   - Download from: https://mixkit.co/free-sound-effects/notification/
   - Or use: https://freesound.org/ (search for "notification bell")
   - Suggested: Short, pleasant bell or chime sound

3. **Test the notification:**
   - Go to Order Management page
   - Wait for a new order (or create a test order)
   - You should hear the notification sound

## Browser Permissions

- Some browsers block autoplay audio
- If no sound plays, check browser settings
- Chrome: Allow sound for this site in settings
- The system will gracefully fallback if audio is blocked

## Custom Sound

Replace `static/sounds/notification.mp3` with your own audio file to customize the notification sound.
