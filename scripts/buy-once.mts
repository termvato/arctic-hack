// Usage: npx tsx scripts/buy-once.mts <creem test product/checkout url> [screenshot.png]
import { payTestCheckout, closeBrowser } from "../src/buyers/checkout";
const [url, shot] = process.argv.slice(2);
const r = await payTestCheckout({ url, email: `buyer+${Date.now()}@example.com`, name: "Test Buyer", screenshot: shot });
console.log(JSON.stringify(r));
await closeBrowser();
