const MODEL = "gemini-3.8-flash";
const ALLOWED_ORIGIN = "https://hanzvizz20-svg.github.io";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Content-Type": "application/json; charset=utf-8",
      "Vary": "Origin"
    };

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (origin !== ALLOWED_ORIGIN) return new Response(JSON.stringify({ error: "Origin tidak diizinkan." }), { status: 403, headers: cors });
    if (request.method !== "POST") return new Response(JSON.stringify({ error: "Gunakan POST." }), { status: 405, headers: cors });
    if (!env.GEMINI_API_KEY) return new Response(JSON.stringify({ error: "Secret GEMINI_API_KEY belum dipasang di Cloudflare Worker." }), { status: 503, headers: cors });

    try {
      const body = await request.json();
      const messages = Array.isArray(body.messages) ? body.messages.slice(-16) : [];
      const contents = messages
        .filter(m => m && ["user", "model"].includes(m.role) && typeof m.text === "string")
        .map(m => ({ role: m.role, parts: [{ text: m.text.slice(0, 8000) }] }));

      if (!contents.length || contents[contents.length - 1].role !== "user") {
        return new Response(JSON.stringify({ error: "Pesan tidak valid." }), { status: 400, headers: cors });
      }

      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent?key=" + encodeURIComponent(env.GEMINI_API_KEY),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: "Kamu adalah HANZ AI ULTRA, asisten berbahasa Indonesia yang ramah, kreatif, jelas, santai, dan tidak kaku. Bantu pengguna dengan penjelasan yang berguna. Jangan mengaku memiliki kemampuan atau akses yang tidak kamu miliki. Tetap patuhi batas keselamatan untuk permintaan yang benar-benar berbahaya." }]
            },
            contents,
            generationConfig: { temperature: 0.85, maxOutputTokens: 2048 }
          })
        }
      );

      const data = await response.json();
      if (!response.ok) {
        return new Response(JSON.stringify({ error: data.error?.message || "Gemini gagal memproses pesan." }), { status: 502, headers: cors });
      }

      const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
      if (!answer) return new Response(JSON.stringify({ error: "Gemini tidak mengembalikan jawaban teks." }), { status: 502, headers: cors });
      return new Response(JSON.stringify({ answer }), { status: 200, headers: cors });
    } catch (error) {
      return new Response(JSON.stringify({ error: "Permintaan gagal. Periksa konfigurasi Worker." }), { status: 500, headers: cors });
    }
  }
};
