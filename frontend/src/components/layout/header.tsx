"use client";

import { Bell, Search } from "lucide-react";
import { motion } from "framer-motion";

interface HeaderProps {
  title: string;
  subtitle?: string;
}

export function Header({ title, subtitle }: HeaderProps) {
  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{
        height: 60,
        background: "var(--card-bg)",
        borderBottom: "1px solid var(--border)",
        padding: "0 24px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexShrink: 0,
      }}
    >
      <div>
        <h1 style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.3px" }}>
          {title}
        </h1>
        {subtitle && (
          <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 1 }}>
            {subtitle}
          </p>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8 }} suppressHydrationWarning>
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          suppressHydrationWarning
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: "#f8fafc",
            border: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <Search size={15} color="var(--text-secondary)" />
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          suppressHydrationWarning
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: "#f8fafc",
            border: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            position: "relative",
          }}
        >
          <Bell size={15} color="var(--text-secondary)" />
          <span style={{
            position: "absolute",
            top: 8,
            right: 8,
            width: 6,
            height: 6,
            background: "var(--indigo)",
            borderRadius: "50%",
            border: "1.5px solid white",
          }} />
        </motion.button>
      </div>
    </motion.header>
  );
}
