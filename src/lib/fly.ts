/* "Added to cart" motion: a small picture flies from the pressed button to the cart button, which then bumps. */
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function bump(target: Element) {
  target.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.2) rotate(-6deg)", offset: 0.4 }, { transform: "scale(0.96)", offset: 0.7 }, { transform: "scale(1)" }],
    { duration: 450, easing: "ease-out" },
  );
}

export function flyToCart(from: Element | null, image?: string) {
  const target = document.getElementById("cart-button");
  if (!target) return;
  if (!from || reduced()) return bump(target);

  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const size = 44;
  const dot = document.createElement("div");
  Object.assign(dot.style, {
    position: "fixed", zIndex: "200", pointerEvents: "none", width: `${size}px`, height: `${size}px`, borderRadius: "50%",
    left: `${a.left + a.width / 2 - size / 2}px`, top: `${a.top + a.height / 2 - size / 2}px`,
    background: image ? `center / cover url("${image}"), #e0a526` : "#e0a526", border: "3px solid #fffcf7",
    boxShadow: "0 6px 16px rgb(74 44 29 / 0.35)",
  });
  document.body.appendChild(dot);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const flight = dot.animate(
    [
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 70}px) scale(0.85)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0.5 },
    ],
    { duration: 700, easing: "cubic-bezier(0.4, 0, 0.6, 1)" },
  );
  flight.onfinish = () => {
    dot.remove();
    bump(target);
  };
}
