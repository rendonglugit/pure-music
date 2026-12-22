// Original still-life and coastal compositions. Draw once per resize or theme.
export function mural(
  c: CanvasRenderingContext2D,
  art: string,
  w: number,
  h: number,
) {
  let seed = 377;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tall = w < h;
  type Paint = string | CanvasGradient;
  function gradient(y: number, y2: number, ...colors: string[]) {
    const g = c.createLinearGradient(0, y, 0, y2);
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  }
  function rect(x: number, y: number, a: number, b: number, color: Paint) {
    c.fillStyle = color;
    c.fillRect(x, y, a, b);
  }
  function oval(
    x: number,
    y: number,
    a: number,
    b: number,
    color: Paint,
    angle = 0,
  ) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, a, b, angle, 0, Math.PI * 2);
    c.fill();
  }
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    oval(x, y, r, r, g);
  }
  function poly(color: Paint, ...xy: number[]) {
    c.beginPath();
    c.moveTo(xy[0], xy[1]);
    for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function line(color: Paint, size: number, ...xy: number[]) {
    c.beginPath();
    c.moveTo(xy[0], xy[1]);
    for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
    c.strokeStyle = color;
    c.lineWidth = size;
    c.stroke();
  }
  const night = art === "night",
    coast = art === "sea",
    rain = art === "room";
  const base = h * (tall ? 0.57 : 0.68),
    sun = w * (tall ? 0.64 : 0.73);
  if (night || coast) {
    rect(
      0,
      0,
      w,
      h,
      night
        ? gradient(0, h, "#050c28", "#19335e", "#726099", "#221e4b")
        : gradient(0, base, "#506e87", "#b58189", "#fea97c", "#ffdfac"),
    );
    if (night) {
      for (let i = 0; i < 68; i++)
        glow(
          w * rnd(),
          base * (0.88 + 0.2 * Math.sin(i * 0.1)),
          w * (0.11 + 0.17 * rnd()),
          i % 2 ? "#66efe017" : "#c886e91f",
        );
      for (let i = 0; i < 1800; i++) {
        const x = w * rnd(),
          y = base * rnd(),
          size = rnd() ** 5 * 2 + 0.35;
        oval(x, y, size, size, "#e6faffac");
        if (i % 43 === 0) {
          glow(x, y, 20, "#a1c8ff88");
          rect(x - 6, y, 12, 1, "#fff8");
          rect(x, y - 6, 1, 12, "#fff9");
        }
      }
      c.save();
      c.translate(sun, base * 0.32);
      c.rotate(-0.42);
      glow(0, 0, 225, "#fff1bc44");
      c.beginPath();
      c.arc(0, 0, 62, 0.8, Math.PI * 2 - 0.8);
      c.bezierCurveTo(-38, -54, -39, 54, 43, 44);
      c.fillStyle = "#fff6d6";
      c.fill();
      c.restore();
      for (let k = 0; k < 4; k++) {
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w; x += 2) {
          const u = x / w;
          c.lineTo(
            x,
            base +
              (k * 0.083 -
                0.22 * Math.abs(u - 0.55) +
                Math.sin(u * 10 + k * 2) * 0.046 +
                Math.sin(u * 34 + k) * 0.014) *
                h +
              rnd() * 4,
          );
        }
        c.lineTo(w, h);
        c.fillStyle = ["#544c80", "#383868", "#1a2347", "#09142c"][k];
        c.fill();
      }
      for (let i = 0; i < 340; i++) {
        const x = w * rnd(),
          height = (0.04 + 0.2 * Math.abs(x / w - 0.5) ** 2) * h * rnd(),
          y = h * (0.88 + 0.06 * Math.sin((x / w) * 5));
        for (let j = 0; j < 8; j++) {
          const r = height * (j + 1) * 0.019,
            b = y - height + j * height * 0.095;
          poly(
            "#091225",
            x,
            b,
            x - r,
            b + height * 0.36,
            x + r,
            b + height * 0.36,
          );
        }
        rect(x - 6, y, 13, h - y, "#091225");
      }
    } else {
      const y = base * 0.68;
      glow(sun, y, 440, "#ffcc82ca");
      oval(sun, y, 80, 80, "#ffedb6");
      for (let i = 0; i < 130; i++) {
        const x = rnd() * w,
          b = rnd() * base * 0.75;
        oval(x, b, w * rnd() * 0.16, 2 + rnd() * 8, "#f9c3a624", -0.055);
      }
      rect(
        0,
        base,
        w,
        h - base,
        gradient(base, h, "#88758a", "#31566a", "#132c45", "#0a2237"),
      );
      for (let i = 0; i < 2800; i++) {
        const t = rnd(),
          x = rnd() * w;
        rect(
          x,
          base + t * (h - base),
          rnd() * w * 0.065,
          1 + rnd() * 3,
          Math.abs(x - sun) < w * rnd() * 0.13
            ? "#ffc48896"
            : i % 2
              ? "#7b98a84d"
              : "#28294058",
        );
      }
      const x = w * (tall ? 0.3 : 0.24);
      c.save();
      c.translate(x, base);
      c.scale(tall ? 0.84 : 1, tall ? 0.84 : 1);
      poly(
        "#373348",
        -600,
        6,
        -350,
        -30,
        -190,
        -45,
        -110,
        -80,
        -38,
        -92,
        105,
        -55,
        200,
        10,
      );
      poly("#ffdebb", -40, -76, -25, -292, 26, -292, 42, -68);
      poly("#ab6262", 6, -292, 26, -292, 42, -68, 13, -75);
      poly("#ac4335", -31, -213, 31, -213, 35, -161, -35, -161);
      rect(-37, -304, 76, 15, "#312739");
      rect(-22, -344, 47, 40, "#ffe7a7");
      poly("#382736", -39, -344, 0, -378, 40, -344);
      rect(0, -399, 3, 28, "#352539");
      glow(0, -325, 130, "#ffd697ac");
      for (let i = -1; i <= 1; i++) rect(i * 22, -343, 3, 40, "#362738");
      for (let i = 0; i < 3; i++) rect(-13, -264 + i * 69, 8, 22, "#3a2c3d");
      c.restore();
      for (let i = 0; i < 150; i++) {
        const x = w * rnd(),
          y = h * (0.95 + rnd() * 0.07);
        line("#101f31", 4, x, y, x - 14, y - rnd() * 85);
      }
    }
  } else {
    // Window, layered skyline, tabletop and the lights of the reading room.
    const desk = h * (tall ? 0.6 : 0.73);
    rect(
      0,
      0,
      w,
      h,
      rain
        ? gradient(0, desk, "#0c172e", "#29455e", "#658899")
        : gradient(0, desk, "#754433", "#e8a05c", "#ffe4ab"),
    );
    const cx = w * (tall ? 0.64 : 0.71);
    if (!rain) {
      glow(cx, desk * 0.58, w * 0.35, "#ffe495");
      oval(cx, desk * 0.58, 90, 90, "#fff2b2");
    }
    for (let j = 0; j < 3; j++) {
      for (let x = -10; x < w;) {
        const width = 55 + rnd() * 125,
          y = desk * (0.19 + j * 0.18 + rnd() * 0.32);
        rect(
          x,
          y,
          width,
          desk - y,
          (rain
            ? ["#394e68", "#25394e", "#172635"]
            : ["#d89965", "#ac6946", "#754533"])[j],
        );
        rect(
          x + width * 0.3,
          y - 16,
          width * 0.36,
          16,
          rain ? "#37465a" : "#ae7049",
        );
        for (let a = x + 11; a < x + width - 12; a += 19)
          for (let b = y + 12; b < desk; b += 31)
            if (rnd() > 0.45)
              rect(a, b, 9, 13, rnd() > 0.65 ? "#ffc885b8" : "#bbb89947");
        x += width + 3;
      }
    }
    for (let i = 0; i < 180; i++) {
      const x = rnd() * w,
        y = desk * (0.48 + 0.5 * rnd());
      glow(x, y, 8 + rnd() * 30, i % 2 ? "#ffa94b75" : "#ffecbf42");
    }
    if (rain)
      for (let i = 0; i < 2600; i++) {
        const x = rnd() * w,
          y = rnd() * desk;
        line("#95d9fc40", rnd() * 2, x, y, x - 5 * rnd(), y + 38 * rnd() ** 4);
        oval(x, y, 1.4, 2.7, "#9bdbfd54");
      }
    for (const x of [0.08, 0.42, 0.86]) {
      rect(w * x, 0, 30, desk, "#191a24");
      rect(w * x + 28, 0, 3, desk, "#a77559");
    }
    rect(0, desk * 0.21, w, 18, "#191a24");
    rect(0, desk - 27, w, 30, "#1e1b22");
    rect(
      0,
      desk,
      w,
      h - desk,
      gradient(desk, h, "#945033", "#412929", "#241824"),
    );
    for (let i = 0; i < 550; i++)
      rect(
        w * rnd(),
        desk + rnd() * (h - desk),
        w * rnd() * 0.19,
        1 + rnd() * 2,
        "#fbb27116",
      );
    const x = w * (tall ? 0.65 : 0.7),
      scale = tall ? 0.83 : 1;
    c.save();
    c.translate(x, desk);
    c.scale(scale, scale);
    if (rain) {
      oval(0, 7, 105, 21, "#1f1c26");
      line("#131927", 24, 0, 0, 120, -218, -18, -412);
      for (const [a, b] of [
        [0, 0],
        [120, -218],
        [-18, -412],
      ])
        oval(a, b, 25, 25, "#262434");
      poly("#172331", -36, -412, -136, -375, -187, -256, 34, -310, 0, -409);
      oval(-76, -284, 115, 23, "#ffdf8f", -0.235);
      glow(-75, -253, 340, "#ff9a39aa");
    } else {
      for (let k = 0; k < 3; k++) {
        const a = k * 372 - 646,
          b = -desk * (0.62 - 0.17 * k);
        rect(a, -desk / scale, 5, desk / scale + b, "#432321");
        poly("#432622", a - 96, b, a - 40, b - 85, a + 38, b - 85, a + 96, b);
        oval(a, b, 96, 13, "#ffde90");
        glow(a, b, 200, "#ffcd71ac");
      }
    }
    glow(0, 64, 320, "#ffb04680");
    for (let i = 0; i < 4; i++) {
      const x = -415 + (i % 2) * 28,
        y = 18 - i * 35;
      rect(x, y, 230, 33, ["#4e2a2a", "#305157", "#a65d35", "#573746"][i]);
      rect(x + 15, y + 4, 4, 24, "#e1af70");
      rect(x + 32, y + 14, 144, 3, "#f1c68e99");
    }
    oval(-50, 135, 157, 26, "#271a22aa");
    oval(-60, 116, 138, 23, "#f1cea0");
    line("#f2cc91", 21, 0, 25, 59, 25, 54, 70, 0, 93);
    poly("#ffe2ae", -139, 2, 18, 2, 3, 112, -111, 112);
    oval(-61, 4, 79, 16, "#fff1c3");
    oval(-61, 6, 69, 11, "#553521");
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(-90 + i * 27, -24);
      c.bezierCurveTo(
        -120 + i * 27,
        -68,
        -50 + i * 27,
        -93,
        -111 + i * 27,
        -155,
      );
      c.strokeStyle = "#ffeac169";
      c.lineWidth = 3;
      c.stroke();
    }
    c.restore();
    for (let i = 0; i < 18; i++) {
      const x = w * 0.94,
        y = desk * 0.99,
        a = 1 + rnd() * 1.4,
        dx = Math.cos(a) * rnd() * 340,
        dy = -Math.sin(a) * rnd() * 480;
      line("#192724", 6, x, y, x + dx, y + dy);
      oval(
        x + dx,
        y + dy,
        26 + rnd() * 25,
        90,
        i % 2 ? "#243936" : "#172a2b",
        a - 1.57,
      );
    }
    poly(
      "#372733",
      w * 0.87,
      desk - 66,
      w,
      desk - 66,
      w,
      desk + 50,
      w * 0.9,
      desk + 50,
    );
  }
  const pixels = c.getImageData(0, 0, w, h);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (rnd() - 0.5) * 11;
    for (let j = 0; j < 3; j++) pixels.data[i + j] += n;
  }
  c.putImageData(pixels, 0, 0);
}
