import { StrictMode, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { textShape } from "@kinepix/gpu";
import { PixelField, useScrollProgress } from "@kinepix/gpu/react";
import "../prototype/style.css";
import { landscape } from "../prototype/landscape";
import { machine } from "../prototype/machine";
import { waves } from "../prototype/waves";
import { CYAN, DEEP_CYAN, DEEP_ORANGE, ORANGE, STARS, WHITE } from "../prototype/palette";

const title = textShape({
  lines: ["KINEPIX"],
  fontFamily: '"Pixelify Sans",sans-serif',
  colors: { edge: WHITE, top: CYAN, bottom: DEEP_CYAN, side: ORANGE, sideFar: DEEP_ORANGE },
  rest: (builder) => builder.fillWithStars(STARS)
});
const journey = [landscape, title, machine, waves];
const shortcut = [landscape, machine, title, waves];

function App() {
  const main = useRef<HTMLElement>(null);
  const progress = useScrollProgress(main, journey.length - 1);
  const [count, setCount] = useState(80_000);
  const [swapped, setSwapped] = useState(false);
  const [clicks, setClicks] = useState(0);
  return (
    <>
      <div className="stage">
        <PixelField
          shapes={swapped ? shortcut : journey}
          progress={progress}
          count={count}
          background="#15183f"
          fallback={<p>Este navegador no tiene WebGL2.</p>}
        />
      </div>
      <main ref={main}>
        <section>
          <h1>PixelField en React</h1>
          <p>El scroll mueve las formas sin volver a renderizar React.</p>
          <button onClick={() => setCount(count === 80_000 ? 30_000 : 80_000)}>
            {count.toLocaleString("es-AR")} píxeles
          </button>
          <button onClick={() => setSwapped(!swapped)}>Cambiar el orden de las formas</button>
          <button onClick={() => setClicks(clicks + 1)}>Clics: {clicks}</button>
        </section>
        <section /><section /><section />
      </main>
    </>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(<StrictMode><App /></StrictMode>);
