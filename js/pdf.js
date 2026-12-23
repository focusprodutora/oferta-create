/*
 * Monta um PDF para imprimir, sem biblioteca: cada arte entra como JPG ocupando
 * a folha inteira (A4) ou meia folha (A5: duas ofertas por A4 deitada).
 */
(function () {
  const OC = (window.OC = window.OC || {});

  // A4 em pontos (1/72 pol)
  const CURTO = 595.28;
  const LONGO = 841.89;
  const FORMATOS = {
    a4: { w: CURTO, h: LONGO, porFolha: 1 },
    a5: { w: LONGO, h: CURTO, porFolha: 2 },
  };

  /** jpgs: [{ blob, w, h }] (w/h em px) → Blob PDF. */
  async function montar(jpgs, formato) {
    const { w, h, porFolha } = FORMATOS[formato];
    const largura = w / porFolha;
    const partes = [];
    const inicio = []; // posição de cada objeto no arquivo
    let pos = 0;
    const enc = new TextEncoder();
    const escrever = (dado) => {
      const bytes = typeof dado === "string" ? enc.encode(dado) : dado;
      partes.push(bytes);
      pos += bytes.length;
    };
    const objeto = (n, ...conteudo) => {
      inicio[n] = pos;
      escrever(`${n} 0 obj\n`);
      conteudo.forEach(escrever);
      escrever("\nendobj\n");
    };

    // 1 = catálogo, 2 = páginas, 3… = imagens, depois página + conteúdo de cada folha
    const folhas = Math.ceil(jpgs.length / porFolha);
    const nImg = (i) => 3 + i;
    const nFolha = (f) => 3 + jpgs.length + f * 2;

    escrever("%PDF-1.4\n");
    objeto(1, "<< /Type /Catalog /Pages 2 0 R >>");
    objeto(2, `<< /Type /Pages /Count ${folhas} /Kids [${Array.from({ length: folhas }, (_, f) => `${nFolha(f)} 0 R`).join(" ")}] >>`);
    for (const [i, jpg] of jpgs.entries()) {
      const bytes = new Uint8Array(await jpg.blob.arrayBuffer());
      objeto(
        nImg(i),
        `<< /Type /XObject /Subtype /Image /Width ${jpg.w} /Height ${jpg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`,
        bytes,
        "\nendstream"
      );
    }
    for (let f = 0; f < folhas; f++) {
      const daFolha = jpgs.map((_, i) => i).slice(f * porFolha, (f + 1) * porFolha);
      const desenho = daFolha.map((i, k) => `q ${largura.toFixed(3)} 0 0 ${h} ${(k * largura).toFixed(3)} 0 cm /I${i} Do Q`).join("\n");
      const imagens = daFolha.map((i) => `/I${i} ${nImg(i)} 0 R`).join(" ");
      objeto(nFolha(f), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << ${imagens} >> >> /Contents ${nFolha(f) + 1} 0 R >>`);
      objeto(nFolha(f) + 1, `<< /Length ${desenho.length} >>\nstream\n${desenho}\nendstream`);
    }
    const xref = pos;
    escrever(`xref\n0 ${inicio.length}\n0000000000 65535 f \n`);
    for (let n = 1; n < inicio.length; n++) escrever(`${String(inicio[n]).padStart(10, "0")} 00000 n \n`);
    escrever(`trailer\n<< /Size ${inicio.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(partes, { type: "application/pdf" });
  }

  OC.pdf = { montar };
})();
