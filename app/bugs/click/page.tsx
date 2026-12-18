"use client";

import { useState } from "react";

const product = { name: "Coffee mug", price: "12.5" as unknown as number };

export default function CartPage() {
  const [total, setTotal] = useState("0.00");
  return (
    <main>
      <h1>Cart</h1>
      <p>{product.name}</p>
      <button onClick={() => setTotal((product.price + 0).toFixed(2))}>Add to cart</button>
      <p>Total: {total}</p>
    </main>
  );
}
