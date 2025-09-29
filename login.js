import axios from "axios";
import { CookieJar } from "tough-cookie";
import { wrapper } from "axios-cookiejar-support";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const BASE = process.env.BASE_URL || "https://tazah1-dashboard.flatpeak.com";
const EMAIL = process.env.EMAIL;
let OTP = process.env.OTP || "";

if (!EMAIL) {
    console.error("No EMAIL env var found");
    process.exit(1);
}

const jar = new CookieJar();
const client = wrapper(
    axios.create({
        baseURL: BASE,
        jar,
        withCredentials: true,
        headers: {
            "x-trpc-source": "nextjs-react",
            "content-type": "application/json",
            accept: "*/*",
        },
        validateStatus: (s) => s >= 200 && s < 400,
    })
);

async function trpc(path, bodies = [{}, { 0: { json: null } }]) {
    for (const body of bodies) {
        try {
            const r = await client.post(path, body);
            if (r.status < 300) return r;
        } catch (err) {
            console.error(`Error calling ${path} with body`, body, err.message);
        }
    }
    throw new Error(`tRPC call failed for ${path}`);
}

function extractMethodId(data) {
    try {
        if (Array.isArray(data)) {
            const first = data[0];
            return (
                first?.result?.data?.json?.methodId ||
                first?.result?.data?.json?.id ||
                null
            );
        }
    } catch (err) {
        console.error("Error extracting methodId:", err.message);
    }
    return null;
}

async function main() {
    // 0) Initialise cookies
    await client.get("/auth?returnUrl=%2F").catch(() => { });

    // 1) Send email
    const loginBody = { 0: { json: { email: EMAIL } } };
    const loginRes = await client.post("/api/trpc/auth.loginEmail?batch=1", loginBody);
    console.log("[*] loginEmail response received");

    // 1.1) Get methodId
    const methodId = extractMethodId(loginRes.data);
    if (!methodId) {
        console.error("Could not find methodId in loginEmail response. Payload:");
        console.dir(loginRes.data, { depth: 6 });
        process.exit(1);
    }
    console.log("[*] methodId:", methodId);

    // 2) Prompt for OTP if not provided
    if (!OTP) {
        const rl = readline.createInterface({ input, output });
        OTP = (await rl.question("Enter 6-digit OTP: ")).trim();
        rl.close();
    }
    if (!OTP) {
        console.error("No OTP provided.");
        process.exit(1);
    }

    // 3) Verify OTP
    const otpBody = { 0: { json: { code: OTP, methodId } } };
    await client.post("/api/trpc/auth.authenticateOtp?batch=1", otpBody);
    console.log("[*] authenticateOtp response received");

    // 4) Fetch auth-protected data
    const queryInput = encodeURIComponent(
        JSON.stringify({ 0: { json: null, meta: { values: ["undefined"] } } })
    );

    const onboardingRes = await client.get(
        `/api/trpc/user.onboardingDetails?batch=1&input=${queryInput}`
    );

    console.log("[*] user.onboardingDetails:");
    console.dir(onboardingRes.data, { depth: 6 });

    try {
        const session = await trpc("/api/trpc/auth.getSession?batch=1");
        console.log("[*] auth.getSession:");
        console.dir(session.data, { depth: 6 });
    } catch (err) {
        console.error("Error fetching session:", err.message);
    }

    console.log("[✓] Logged in and fetched protected data");
}

main().catch((e) => {
    console.error("[x] Error:", e.response?.status, e.response?.data || e.message);
    process.exit(1);
});
