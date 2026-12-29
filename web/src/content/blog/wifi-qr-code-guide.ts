import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "wifi-qr-code-guide",
  title: "Wi-Fi QR Codes Explained: Format, Security and Printing",
  description:
    "How Wi-Fi QR codes work: the WIFI: text format, WPA, WEP and open networks, hidden SSIDs, guest network safety, printing a card and scanning on phones.",
  category: "qr",
  tags: ["wifi", "qr codes", "network security", "guest wifi"],
  published: "2026-10-14",
  emoji: "phone",
  cover: "/blog/wifi-qr-code-guide.webp",
  tools: ["qr-barcode"],
  body: `Reading out a Wi-Fi password like "capital K, zero, not the letter O" is a small ritual most hosts would happily skip. A Wi-Fi QR code replaces it: guests point their camera at a code and their phone offers to join the network. It is useful at home, in an office, in a rental apartment or at a café counter. This guide explains what is actually inside a Wi-Fi QR code, which security settings to pick, how hidden networks work, and how to print a card that doesn't become a security problem.

## What is inside a Wi-Fi QR code

A QR code just stores text. What makes a Wi-Fi code special is that the text follows a simple, widely recognized format that phones know how to interpret. It looks like this:

\`WIFI:T:WPA;S:HomeNetwork;P:correct-horse-battery;H:false;;\`

Each part is a short field followed by a semicolon:

| Field | Meaning | Example |
|---|---|---|
| \`T:\` | Security type | \`WPA\`, \`WEP\` or \`nopass\` |
| \`S:\` | Network name (SSID) | \`HomeNetwork\` |
| \`P:\` | Password | \`correct-horse-battery\` |
| \`H:\` | Hidden network | \`true\` or \`false\` (often omitted) |

The payload ends with two semicolons. If your network name or password contains special characters such as a semicolon, comma, colon, quotation mark or backslash, they need to be escaped with a backslash so the phone doesn't misread where one field ends. A good generator does this automatically, which is one reason not to type the format by hand.

One important consequence: **the password is stored as plain text** inside the code. Anyone who scans it, or photographs it and decodes it later, can read the password. Treat a Wi-Fi QR code like a sticky note with the password written on it.

## Choosing the right security type

Your QR code needs to match how your router is configured. You can usually find this in the router's admin page or app, often under "Wireless" or "Security".

- **WPA / WPA2 / WPA3:** use \`WPA\`. This single value covers the modern WPA family and is what most home and office networks need. Some newer phones and specifications recognize additional values for WPA3-only networks, but \`WPA\` is the most widely supported choice at the time of writing.
- **WEP:** an old and weak standard. If your router still uses WEP, the better fix is to switch the router to WPA2 or WPA3 if it supports it.
- **No password (open network):** use \`nopass\` and leave the password out. Common for public hotspots with a sign-in page.

Enterprise networks that use a username and certificate (often called WPA2-Enterprise or 802.1X) are a different case. Basic Wi-Fi QR codes don't handle them well, so follow your IT team's instructions there.

## Hidden networks

A hidden network doesn't broadcast its name, so it won't appear in your phone's list of nearby networks. Setting \`H:true\` tells the scanning phone to look for it anyway.

Hiding the name is sometimes presented as a security measure, but it offers little real protection: the name can still be seen by anyone monitoring wireless traffic. It can also make connections slightly less reliable on some devices. If you do use a hidden network, mark it as hidden in the QR code, or guests' phones may fail to join without a clear error.

## Use a guest network

Because the password inside a Wi-Fi QR code is easy to read, the network you share should be one you are comfortable handing out. Most modern routers support a separate **guest network**, and it is worth using:

- **Isolation:** guest networks often keep visitors away from your own computers, printers and smart home devices. Check your router's settings, as the option may be called "client isolation" or "allow guests to see each other and access my local network".
- **Easy rotation:** you can change the guest password after a busy weekend or a tenant moving out, then print a new card, without touching the devices on your main network.
- **Bandwidth limits:** some routers let you cap guest speed so a visitor's downloads don't slow down your work calls.

> Tip: if you rent out a property or run a café, change the guest password on a schedule, such as monthly or between guests, and reprint the card. It takes a minute with a generator.

## Creating and printing a Wi-Fi card

Snapdeft's [QR & Barcode tool](/tools/qr-barcode) has a dedicated Wi-Fi option. You enter the network name, pick the security type (WPA/WPA2/WPA3, WEP or None), type the password, and switch on "Hidden network" if needed. The code appears as you type, and it is built in your browser, so the password isn't sent to Snapdeft's servers.

From there you can:

1. Download the code as **PNG** for messages and screens, or **SVG** for sharp printing at any size.
2. Use **Print Wi-Fi card** to print a simple card with the network name, the code, the password and a short "point your phone camera" line.
3. Optionally adjust colors, but keep strong contrast. The tool warns you if the colors are too close.

For printing, a code around 4 to 6 cm wide is comfortable for scanning from arm's length. Keep a clear margin around it and avoid glossy laminate under bright lights. The step-by-step version lives in our [Wi-Fi QR code how-to](/how-to/create-qr-code-for-wifi).

The tool is free, along with Snapdeft's other on-device tools. Optional AI features are marked ✦ and use AI credits, but you don't need any to create or scan a Wi-Fi code.

## Scanning on iPhone and Android

Recent iPhones and many Android phones can read Wi-Fi QR codes straight from the built-in camera app: you point the camera at the code and tap the prompt to join. On some Android phones the scanner lives in the Wi-Fi settings screen or in Google Lens instead of the camera. Support and menus vary by phone model and software version, so if the camera does nothing, look for a QR scanner icon in Wi-Fi settings or quick settings.

You can also scan a code from a photo or screenshot with Snapdeft's scanner, which shows the network name, security type and password before you do anything with it. That is handy for checking a printed card is correct, or for joining from a laptop by copying the password. The same scanner reads product barcodes too; see [how to read a barcode online](/how-to/read-barcode-online).

## Common problems

- **Phone says it can't join:** check the security type matches the router, and that the password is exactly right, including capital letters.
- **Code doesn't scan at all:** print it larger, increase contrast, or move away from glare.
- **It worked last week but not now:** the router password probably changed. Generate a new code.
- **Hidden network not found:** make sure the code marks it as hidden, and that the guest is within range.

## Wrapping up

A Wi-Fi QR code is just a short line of text in the \`WIFI:\` format, with the security type, network name and password inside. That makes it convenient and also means anyone who scans it learns the password, so share a guest network, rotate its password now and then, and print the card somewhere you are happy for visitors to see. With a generator that runs in your browser, creating and reprinting a card takes a minute.`,
  faq: [
    {
      q: "Can someone see my Wi-Fi password from the QR code?",
      a: "Yes. The password is stored as plain text inside the code, and any QR scanner can display it. Only share codes for networks you are happy to give out, ideally a guest network.",
    },
    {
      q: "Which security option should I pick for a WPA2 or WPA3 router?",
      a: "Choose WPA. That value covers the WPA family and is the most widely supported option for Wi-Fi QR codes. Use WEP only if your router genuinely uses WEP, and nopass for open networks.",
    },
    {
      q: "Do I need an app to scan a Wi-Fi QR code?",
      a: "Usually not. Recent iPhones and many Android phones read Wi-Fi codes from the built-in camera or from a scanner in Wi-Fi settings. Support varies by model and software version, and a browser-based scanner works as a fallback.",
    },
  ],
};
