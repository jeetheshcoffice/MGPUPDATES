# Manjeshwar Grama Panchayath portal — design upgrade

This update refreshes the existing React frontend while retaining its current announcement feed and publishing features.

## Visual improvements
- Premium navy, teal and soft-white visual theme.
- Animated hero area with glass-style identity card, orbit rings and floating labels.
- Sticky responsive navigation and live date/time display.
- Refined typography using DM Sans, Manrope and Noto Sans Malayalam.
- Responsive announcement cards, smoother image interactions, document rows and pagination.
- Animated loading state, hover feedback, modal transitions and reduced-motion accessibility support.
- Existing staff login, create/edit/delete, HTML/CSS post mode, image/PDF attachments, WhatsApp/Facebook sharing and JPG download remain in place.

## Apply / deploy
1. Keep a backup of your currently hosted project.
2. Replace the project source with these updated files.
3. **Keep your existing private `.env` file** from your current project. It is intentionally not included in this ZIP to avoid exposing credentials.
4. In the project folder run `npm install` and then `npm run build`.
5. Deploy the newly generated `dist` folder (or redeploy the project through your existing hosting provider's build workflow).

The API endpoint and server implementation were not intentionally changed. This is a frontend design refresh.


## Image preview and visual effects update (30 Nov 2026)
- Uploaded image attachments now render in flexible, responsive image frames that preserve portrait, landscape and square image proportions without cropping the source image.
- All attached photos on a post are displayed, rather than hiding images after the first few.
- The staff composer displays local previews of selected photos before publishing.
- Added subtle animated ambient gradients behind the feed and within announcement cards, with hover lift/glow effects.
- Existing reduced-motion accessibility rules remain in place.
