"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Brain,
  FolderKanban,
  Phone,
  MessageSquare,
  AlertTriangle,
  FileText,
  BookOpen,
  Bell,
  Upload,
  ClipboardList,
  LayoutDashboard,
  Library,
  Timer,
  Mic,
  BarChart2,
  Download,
} from "lucide-react";

const navItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/brain", label: "Brain", icon: Brain },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/call", label: "Call Session", icon: Phone, highlight: true },
  { href: "/interview", label: "Interview", icon: Mic },
  { href: "/assistant", label: "AI Assistant", icon: MessageSquare },
  { href: "/warnings", label: "Warnings", icon: AlertTriangle },
  { href: "/proposals", label: "Proposals", icon: FileText },
  { href: "/phrases", label: "Phrase Bank", icon: BookOpen },
  { href: "/templates", label: "Templates", icon: Library },
  { href: "/reminders", label: "Reminders", icon: Bell },
  { href: "/monitoring", label: "Monitoring", icon: BarChart2 },
  { href: "/import", label: "Import Chat", icon: Upload },
  { href: "/debrief", label: "Debrief", icon: ClipboardList },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside style={{
      width: 228,
      minWidth: 228,
      height: "100%",
      background: "var(--sidebar-bg)",
      borderRight: "1px solid var(--border)",
      display: "flex",
      flexDirection: "column",
      padding: "20px 12px",
      gap: 0,
    }}>
      {/* Logo */}
      <div style={{ padding: "4px 8px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: "linear-gradient(135deg, #6366f1, #4f46e5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 4px 12px rgba(99,102,241,0.35)",
          }}>
            <span style={{ fontSize: 16, fontWeight: 800, color: "white", letterSpacing: "-0.5px" }}>P</span>
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.3px" }}>
              Proxie
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 1 }}>
              AI Assistant
            </div>
          </div>
        </div>
      </div>

      {/* Nav label */}
      <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.08em", textTransform: "uppercase", padding: "0 12px 8px" }}>
        Menu
      </div>

      {/* Nav items */}
      <nav style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href !== "/" && pathname.startsWith(item.href));

          return (
            <Link key={item.href} href={item.href} style={{ textDecoration: "none" }}>
              <motion.div
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.97 }}
                className={`sidebar-item${isActive ? " active" : ""}`}
              >
                {isActive && (
                  <motion.div
                    layoutId="sidebar-active"
                    style={{
                      position: "absolute",
                      left: 0,
                      top: "50%",
                      transform: "translateY(-50%)",
                      width: 3,
                      height: 18,
                      background: "var(--indigo)",
                      borderRadius: 99,
                    }}
                    transition={{ type: "spring", stiffness: 400, damping: 35 }}
                  />
                )}
                <Icon
                  size={15}
                  style={{ flexShrink: 0, opacity: isActive ? 1 : 0.6 }}
                />
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.highlight && (
                  <span style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "var(--indigo)",
                    animation: "pulse 2s infinite",
                  }} />
                )}
              </motion.div>
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div style={{
        paddingTop: 16,
        borderTop: "1px solid var(--border)",
        marginTop: 8,
      }}>
        {/* Download Electron Button */}
        <a
          href="http://localhost:8000/downloads/electron"
          target="_blank"
          rel="noopener noreferrer"
          style={{ textDecoration: "none" }}
        >
          <motion.div
            whileHover={{ scale: 1.02, boxShadow: "0 4px 16px rgba(99,102,241,0.35)" }}
            whileTap={{ scale: 0.98 }}
            style={{
              padding: "10px 12px",
              marginBottom: 12,
              background: "linear-gradient(135deg, #6366f1, #4f46e5)",
              borderRadius: 10,
              display: "flex",
              alignItems: "center",
              gap: 10,
              cursor: "pointer",
              boxShadow: "0 2px 8px rgba(99,102,241,0.25)",
            }}
          >
            <Download size={16} color="white" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "white" }}>
                Download Electron
              </div>
              <div style={{ fontSize: 10, color: "rgba(255,255,255,0.8)" }}>
                Desktop auto-type app
              </div>
            </div>
          </motion.div>
        </a>

        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px" }}>
          <div style={{
            width: 32,
            height: 32,
            borderRadius: "50%",
            background: "linear-gradient(135deg, #6366f1, #818cf8)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 13,
            fontWeight: 700,
            color: "white",
            flexShrink: 0,
          }}>
            F
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>Fahmi</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Freelancer</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
