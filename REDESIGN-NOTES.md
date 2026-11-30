MANJESHWAR GRAMA PANCHAYATH PORTAL — VISUAL REFRESH

What changed
- Reworked the visual styling in client/src/styles.css with a modern civic-portal look.
- Added responsive layouts and refined spacing for desktop, tablet and mobile.
- Added subtle entrance, hover, shimmer, pulse, floating and modal animations.
- Added keyboard focus states and reduced-motion support.
- Added Inter and Noto Sans Malayalam font loading alongside Manrope / DM Sans.

What was intentionally preserved
- Existing React components and announcement data flow.
- Existing admin login, create/edit/delete, image/PDF display, WhatsApp/Facebook sharing,
  JPG export and 15-post pagination code.
- Existing API endpoint configuration and server code. No database or credentials were changed.

Deploy
1. Keep this folder as the project root.
2. Run: npm install
3. Run: npm run build
4. Deploy the generated dist folder if your host expects static files, or deploy the project
   using your host's existing build/start settings.
5. Test the public feed, staff login, create/edit/delete, file upload, share links and pagination
   on the live deployment.

IMPORTANT
- The .env file from the supplied archive has deliberately NOT been included in this redesign ZIP.
  Restore environment values privately from your secure backup/hosting dashboard; never commit .env.
- The supplied frontend currently contains its own API_URL setting. This redesign leaves that
  integration untouched to avoid breaking the currently hosted site. The archive also contains
  a separate Express/MongoDB server implementation; verify which backend your live deployment
  actually uses before changing API_URL or deployment routing.
