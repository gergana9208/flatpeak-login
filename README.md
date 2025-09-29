# FlatPeak Demo Login (HTTP-only)

Automates login to https://tazah1-dashboard.flatpeak.com using raw HTTP (axios).  
Flow: email -> OTP (tRPC) -> fetches protected data (`user.onboardingDetails`).

## Run
```bash
npm i axios tough-cookie axios-cookiejar-support
# package.json contains: { "type": "module" }
EMAIL=you@example.com node login.js
# enter 6-digit OTP when prompted
