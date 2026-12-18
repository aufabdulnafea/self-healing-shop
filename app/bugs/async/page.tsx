"use client";

import { useEffect, useState } from "react";
import { asset } from "@/lib/asset";

type Product = { id: number; name: string; price: number };

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  useEffect(() => {
    fetch(asset("/products.json"))
      .then((res) => res.text())
      .then((text) => setProducts(JSON.parse(text)));
  }, []);
  return (
    <main>
      <h1>Products</h1>
      <ul>
        {products.map((p) => (
          <li key={p.id}>
            {p.name}: ${p.price}
          </li>
        ))}
      </ul>
    </main>
  );
}
