import type { SoftHoldInfo } from "./rulesEngine";

export async function sendCallPayment(hold: SoftHoldInfo, phone: string, demo: boolean) {
  const link = "upi://pay?" + new URLSearchParams({
    pa: "okghumo@upi", pn: hold.operatorName, am: String(hold.totalToken), cu: "INR",
    tn: hold.activityName + " " + hold.slot,
  });
  if (demo) return { status: "simulated", link };
  const template = process.env.TWILIO_WHATSAPP_CONTENT_SID;
  const sent = /^\+91[6-9]\d{9}$/.test(phone) && await sendWhatsAppTemplate(phone, template, {
    1: hold.activityName, 2: hold.slot, 3: String(hold.totalToken), 4: link,
  });
  return { status: sent ? "sent" : "unavailable", link };
}

export async function sendWhatsAppTemplate(phone: string, template: string | undefined, variables: Record<string, string>) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM;
  if (!sid || !token || !from || !template || !/^\+[1-9]\d{7,14}$/.test(phone)) return false;
  try {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Basic " + Buffer.from(sid + ":" + token).toString("base64") },
      body: new URLSearchParams({ To: "whatsapp:" + phone, From: from, ContentSid: template,
        ContentVariables: JSON.stringify(variables) }),
    });
    const result = await response.json();
    return Boolean(response.ok && result.sid);
  } catch {
    return false;
  }
}
