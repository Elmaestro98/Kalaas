import type { Role } from "@prisma/client";
import {
  Banknote,
  BarChart3,
  BellRing,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  GraduationCap,
  ClipboardList,
  ClipboardCheck,
  Eye,
  UserRoundX,
  CalendarClock,
  FileWarning,
  Mail,
  FolderKanban,
  LayoutDashboard,
  MessageSquareText,
  PenLine,
  Receipt,
  Settings,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";

import type { NavSection } from "@/type/navSection";
import {
  FINANCES_LECTURE,
  LIBELLES_ROLES,
  NOTES,
  PEDAGOGIE,
  PROFESSEURS_LECTURE,
  PROJETS,
  SCOLARITE,
  SECRETARIAT,
  VIE_SCOLAIRE,
} from "@/lib/roles";

// Le Directeur général est ramené à « DIRECTEUR » à la connexion : il voit donc tout ce que voit le directeur
const TOUS: Role[] = [...VIE_SCOLAIRE, "CHARGE_PROJETS"];
const BUREAU: Role[] = ["DIRECTEUR", "CAISSIER"];

export const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      {
        href: "/dashboard",
        label: "Tableau de bord",
        icon: LayoutDashboard,
        roles: TOUS,
      },
    ],
  },
  {
    title: "Scolarité",
    items: [
      { href: "/students", label: "Apprenants", icon: Users, roles: SCOLARITE },
      {
        href: "/enrollments",
        label: "Inscriptions",
        icon: ClipboardList,
        roles: SCOLARITE,
      },
      {
        href: "/courses",
        label: "Formations",
        icon: BookOpen,
        roles: PEDAGOGIE,
      },
      {
        href: "/attendance",
        label: "Présences",
        icon: CalendarCheck,
        roles: VIE_SCOLAIRE,
      },
      {
        href: "/grades",
        label: "Notes",
        icon: PenLine,
        roles: NOTES,
      },
      {
        href: "/reclamations",
        label: "Réclamations",
        icon: MessageSquareText,
        roles: NOTES,
      },
      {
        href: "/teachers",
        label: "Professeurs",
        icon: GraduationCap,
        roles: PROFESSEURS_LECTURE,
      },
      {
        href: "/timetable",
        label: "Emplois du temps",
        icon: CalendarDays,
        roles: VIE_SCOLAIRE,
      },
    ],
  },
  {
    title: "Finances",
    items: [
      {
        href: "/payments",
        label: "Encaissements",
        icon: Wallet,
        roles: FINANCES_LECTURE,
      },
      {
        href: "/unpaid",
        label: "Impayés et relances",
        icon: BellRing,
        roles: SCOLARITE,
      },
      {
        href: "/expenses",
        label: "Dépenses",
        icon: Receipt,
        roles: BUREAU,
      },
      {
        href: "/payroll",
        label: "Paie des vacataires",
        icon: Banknote,
        roles: BUREAU,
      },
      {
        href: "/reports",
        label: "Rapports",
        icon: BarChart3,
        roles: ["DIRECTEUR"],
      },
    ],
  },
  {
    title: "Suivi pédagogique",
    items: [
      { href: "/pedagogy/absences", label: "Absentéisme", icon: UserRoundX, roles: PEDAGOGIE },
      { href: "/pedagogy/grading", label: "Saisie des notes", icon: ClipboardCheck, roles: PEDAGOGIE },
      { href: "/pedagogy/visits", label: "Visites de classe", icon: Eye, roles: PEDAGOGIE },
    ],
  },
  {
    title: "Secrétariat",
    items: [
      { href: "/appointments", label: "Rendez-vous", icon: CalendarClock, roles: SECRETARIAT },
      { href: "/records", label: "Dossiers incomplets", icon: FileWarning, roles: SCOLARITE },
      { href: "/mail", label: "Courrier", icon: Mail, roles: SECRETARIAT },
    ],
  },
  {
    title: "Projets",
    items: [
      {
        href: "/projects",
        label: "Projets",
        icon: FolderKanban,
        roles: PROJETS,
      },
    ],
  },
  {
    title: "Réglages",
    items: [
      {
        href: "/team",
        label: "Équipe",
        icon: UserCog,
        roles: ["DIRECTEUR"],
      },
      {
        href: "/settings",
        label: "Paramètres",
        icon: Settings,
        roles: ["DIRECTEUR"],
      },
    ],
  },
];

export const ROLE_LABELS: Record<Role, string> = LIBELLES_ROLES;
