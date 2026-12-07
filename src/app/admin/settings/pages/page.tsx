"use client";

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { sanitizeClientHtml } from '@/lib/security';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Loader2,
  PlusCircle,
  Trash2,
  Edit,
  ExternalLink,
  Eye,
  Save,
  Search,
  ArrowUp,
  ArrowDown,
  Sparkles,
  CheckCircle2,
  Link2,
  Globe,
  Compass,
  FileText,
  Menu as MenuIcon,
  RotateCcw,
  MoreHorizontal,
  Code,
  Layers,
  PanelTop,
} from 'lucide-react';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, docToJSON } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';

export interface CustomPage {
  id: string;
  _id?: string;
  title: string;
  slug: string;
  content: string;
  isPublished?: boolean;
  metaTitle?: string;
  metaDescription?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MenuItem {
  id: string;
  label: string;
  href: string;
  type?: 'custom' | 'page' | 'category';
  target?: '_self' | '_blank';
  isEnabled: boolean;
  order: number;
}

const DEFAULT_PRIMARY_MENU: MenuItem[] = [
  { id: 'pm-1', label: 'Campaign', href: '/products', type: 'custom', isEnabled: true, order: 0 },
  { id: 'pm-2', label: 'Trending', href: '/products', type: 'custom', isEnabled: true, order: 1 },
  { id: 'pm-3', label: 'Brands', href: '/products', type: 'custom', isEnabled: true, order: 2 },
  { id: 'pm-4', label: 'AI Finder', href: '/recommendations', type: 'custom', isEnabled: true, order: 3 },
  { id: 'pm-5', label: 'Support', href: '/track-order', type: 'custom', isEnabled: true, order: 4 },
];

const DEFAULT_SECONDARY_MENU: MenuItem[] = [
  { id: 'sm-1', label: 'Privacy Policy', href: '/privacy-policy', type: 'page', isEnabled: true, order: 0 },
  { id: 'sm-2', label: 'Terms and conditions', href: '/terms-and-conditions', type: 'page', isEnabled: true, order: 1 },
  { id: 'sm-3', label: 'Return and Refund Policy', href: '/return-and-refund-policy', type: 'page', isEnabled: true, order: 2 },
  { id: 'sm-4', label: 'EMI', href: '/emi', type: 'page', isEnabled: true, order: 3 },
  { id: 'sm-5', label: 'Warranty', href: '/warranty', type: 'page', isEnabled: true, order: 4 },
  { id: 'sm-6', label: 'Delivery Policy', href: '/delivery-policy', type: 'page', isEnabled: true, order: 5 },
  { id: 'sm-7', label: 'Support Center', href: '/support-center', type: 'page', isEnabled: true, order: 6 },
  { id: 'sm-8', label: 'Contact Us', href: '/contact-us', type: 'page', isEnabled: true, order: 7 },
];

export default function MenuAndPagesPage() {
  const { toast } = useToast();

  // State
  const [activeTab, setActiveTab] = useState<'primary' | 'secondary' | 'pages'>('primary');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Data
  const [pages, setPages] = useState<CustomPage[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string; permalink: string }>>([]);
  const [primaryMenu, setPrimaryMenu] = useState<MenuItem[]>(DEFAULT_PRIMARY_MENU);
  const [secondaryMenu, setSecondaryMenu] = useState<MenuItem[]>(DEFAULT_SECONDARY_MENU);

  // Search & Filters
  const [pageSearchQuery, setPageSearchQuery] = useState('');

  // Page Form Dialog
  const [isPageDialogOpen, setIsPageDialogOpen] = useState(false);
  const [pageToEdit, setPageToEdit] = useState<CustomPage | null>(null);
  const [pageTitle, setPageTitle] = useState('');
  const [pageSlug, setPageSlug] = useState('');
  const [pageContent, setPageContent] = useState('');
  const [pagePublished, setPagePublished] = useState(true);
  const [pageMetaTitle, setPageMetaTitle] = useState('');
  const [pageMetaDescription, setPageMetaDescription] = useState('');
  const [isContentPreview, setIsContentPreview] = useState(false);

  // Page Delete Dialog
  const [pageToDelete, setPageToDelete] = useState<CustomPage | null>(null);

  // Menu Item Dialog (for Add / Edit)
  const [isMenuItemDialogOpen, setIsMenuItemDialogOpen] = useState(false);
  const [menuTargetGroup, setMenuTargetGroup] = useState<'primary' | 'secondary'>('primary');
  const [menuItemToEdit, setMenuItemToEdit] = useState<MenuItem | null>(null);
  const [menuSourceType, setMenuSourceType] = useState<'custom' | 'page' | 'category'>('custom');
  const [menuLabel, setMenuLabel] = useState('');
  const [menuHref, setMenuHref] = useState('');
  const [menuOpenInNewTab, setMenuOpenInNewTab] = useState(false);
  const [menuIsEnabled, setMenuIsEnabled] = useState(true);

  // Load Initial Data
  const loadData = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch Pages
      const pagesSnap = await getDocs(collection({} as any, 'pages'));
      const pagesList: CustomPage[] = pagesSnap.docs.map(docSnap => {
        const d = docToJSON(docSnap);
        return {
          id: docSnap.id,
          _id: docSnap.id,
          title: d.title || docSnap.id,
          slug: d.slug || docSnap.id,
          content: d.content || '',
          isPublished: d.isPublished !== false,
          metaTitle: d.metaTitle || '',
          metaDescription: d.metaDescription || '',
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        };
      });
      setPages(pagesList);

      // 2. Fetch Categories for menu pickers
      try {
        const catSnap = await getDocs(collection({} as any, 'categories'));
        const catList = catSnap.docs.map(d => {
          const item = docToJSON(d);
          return {
            id: d.id,
            name: item.name || d.id,
            permalink: item.permalink || d.id,
          };
        });
        setCategories(catList);
      } catch (catErr) {
        console.warn('Could not load categories for menu dropdowns:', catErr);
      }

      // 3. Fetch Menus from public_content/homepage
      const hpRef = doc({} as any, 'public_content', 'homepage');
      const hpSnap = await getDoc(hpRef);
      if (hpSnap.exists()) {
        const hpData = docToJSON(hpSnap);
        if (hpData.primaryMenu && Array.isArray(hpData.primaryMenu)) {
          setPrimaryMenu(hpData.primaryMenu);
        } else {
          setPrimaryMenu(DEFAULT_PRIMARY_MENU);
        }

        if (hpData.secondaryMenu && Array.isArray(hpData.secondaryMenu)) {
          setSecondaryMenu(hpData.secondaryMenu);
        } else if (hpData.footer?.companyLinks && Array.isArray(hpData.footer.companyLinks)) {
          setSecondaryMenu(
            hpData.footer.companyLinks.map((l: any, idx: number) => ({
              id: `sm-${idx + 1}`,
              label: l.label,
              href: l.href,
              type: 'page',
              isEnabled: true,
              order: idx,
            }))
          );
        } else {
          setSecondaryMenu(DEFAULT_SECONDARY_MENU);
        }
      } else {
        setPrimaryMenu(DEFAULT_PRIMARY_MENU);
        setSecondaryMenu(DEFAULT_SECONDARY_MENU);
      }
    } catch (err) {
      console.error('Failed to load menu & pages data:', err);
      toast({
        variant: 'destructive',
        title: 'Error loading data',
        description: 'Could not fetch pages and menus from the database.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filtered pages for table
  const filteredPages = useMemo(() => {
    if (!pageSearchQuery.trim()) return pages;
    const q = pageSearchQuery.toLowerCase();
    return pages.filter(
      p => p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q)
    );
  }, [pages, pageSearchQuery]);

  // Handle Save Primary Menu
  const handleSavePrimaryMenu = async () => {
    setIsSaving(true);
    try {
      const hpRef = doc({} as any, 'public_content', 'homepage');
      await setDoc(hpRef, { primaryMenu }, { merge: true });
      toast({
        title: 'Primary Menu Saved',
        description: 'Primary Menu items before the Hero poster have been updated.',
      });
    } catch (err) {
      console.error('Failed to save primary menu:', err);
      toast({
        variant: 'destructive',
        title: 'Failed to Save',
        description: 'Could not update primary menu in database.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Save Secondary Menu
  const handleSaveSecondaryMenu = async () => {
    setIsSaving(true);
    try {
      const hpRef = doc({} as any, 'public_content', 'homepage');
      // Update both secondaryMenu and footer.companyLinks to ensure consistency
      const formattedCompanyLinks = secondaryMenu
        .filter(m => m.isEnabled !== false)
        .map(m => ({ label: m.label, href: m.href }));

      await setDoc(
        hpRef,
        {
          secondaryMenu,
          footer: { companyLinks: formattedCompanyLinks },
        },
        { merge: true }
      );

      toast({
        title: 'Secondary Menu Saved',
        description: 'Footer Company column links have been updated.',
      });
    } catch (err) {
      console.error('Failed to save secondary menu:', err);
      toast({
        variant: 'destructive',
        title: 'Failed to Save',
        description: 'Could not update secondary menu in database.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Reordering helpers
  const moveMenuItem = (group: 'primary' | 'secondary', index: number, direction: 'up' | 'down') => {
    const list = group === 'primary' ? [...primaryMenu] : [...secondaryMenu];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= list.length) return;

    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;

    // Recalculate order
    const updated = list.map((item, idx) => ({ ...item, order: idx }));
    if (group === 'primary') setPrimaryMenu(updated);
    else setSecondaryMenu(updated);
  };

  const toggleMenuItem = (group: 'primary' | 'secondary', id: string, isEnabled: boolean) => {
    const list = group === 'primary' ? [...primaryMenu] : [...secondaryMenu];
    const updated = list.map(item => (item.id === id ? { ...item, isEnabled } : item));
    if (group === 'primary') setPrimaryMenu(updated);
    else setSecondaryMenu(updated);
  };

  const deleteMenuItem = (group: 'primary' | 'secondary', id: string) => {
    const list = group === 'primary' ? [...primaryMenu] : [...secondaryMenu];
    const updated = list.filter(item => item.id !== id).map((item, idx) => ({ ...item, order: idx }));
    if (group === 'primary') setPrimaryMenu(updated);
    else setSecondaryMenu(updated);
  };

  // Open Menu Item Dialog
  const handleOpenMenuItemDialog = (group: 'primary' | 'secondary', itemToEdit?: MenuItem) => {
    setMenuTargetGroup(group);
    if (itemToEdit) {
      setMenuItemToEdit(itemToEdit);
      setMenuSourceType(itemToEdit.type || 'custom');
      setMenuLabel(itemToEdit.label);
      setMenuHref(itemToEdit.href);
      setMenuOpenInNewTab(itemToEdit.target === '_blank');
      setMenuIsEnabled(itemToEdit.isEnabled !== false);
    } else {
      setMenuItemToEdit(null);
      setMenuSourceType('custom');
      setMenuLabel('');
      setMenuHref('');
      setMenuOpenInNewTab(false);
      setMenuIsEnabled(true);
    }
    setIsMenuItemDialogOpen(true);
  };

  // Save Menu Item from dialog
  const handleSaveMenuItemDialog = () => {
    if (!menuLabel.trim()) {
      toast({ variant: 'destructive', title: 'Label Required', description: 'Please enter a title for the menu item.' });
      return;
    }
    if (!menuHref.trim()) {
      toast({ variant: 'destructive', title: 'URL Required', description: 'Please provide a valid URL or path.' });
      return;
    }

    const list = menuTargetGroup === 'primary' ? [...primaryMenu] : [...secondaryMenu];

    if (menuItemToEdit) {
      const updated = list.map(m =>
        m.id === menuItemToEdit.id
          ? {
              ...m,
              label: menuLabel.trim(),
              href: menuHref.trim(),
              type: menuSourceType,
              target: menuOpenInNewTab ? ('_blank' as const) : ('_self' as const),
              isEnabled: menuIsEnabled,
            }
          : m
      );
      if (menuTargetGroup === 'primary') setPrimaryMenu(updated);
      else setSecondaryMenu(updated);
    } else {
      const newItem: MenuItem = {
        id: `${menuTargetGroup === 'primary' ? 'pm' : 'sm'}-${Date.now()}`,
        label: menuLabel.trim(),
        href: menuHref.trim(),
        type: menuSourceType,
        target: menuOpenInNewTab ? '_blank' : '_self',
        isEnabled: menuIsEnabled,
        order: list.length,
      };
      if (menuTargetGroup === 'primary') setPrimaryMenu([...list, newItem]);
      else setSecondaryMenu([...list, newItem]);
    }

    setIsMenuItemDialogOpen(false);
    toast({
      title: menuItemToEdit ? 'Menu Item Updated' : 'Menu Item Added',
      description: `Remember to click "Save ${menuTargetGroup === 'primary' ? 'Primary' : 'Secondary'} Menu" to persist changes.`,
    });
  };

  // Page Form Handlers
  const handleOpenPageForm = (page?: CustomPage) => {
    if (page) {
      setPageToEdit(page);
      setPageTitle(page.title);
      setPageSlug(page.slug);
      setPageContent(page.content);
      setPagePublished(page.isPublished !== false);
      setPageMetaTitle(page.metaTitle || '');
      setPageMetaDescription(page.metaDescription || '');
    } else {
      setPageToEdit(null);
      setPageTitle('');
      setPageSlug('');
      setPageContent('');
      setPagePublished(true);
      setPageMetaTitle('');
      setPageMetaDescription('');
    }
    setIsContentPreview(false);
    setIsPageDialogOpen(true);
  };

  const handleSlugify = (text: string) => {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  };

  const handlePageTitleChange = (val: string) => {
    setPageTitle(val);
    if (!pageToEdit) {
      setPageSlug(handleSlugify(val));
    }
  };

  const handleInsertHtmlTag = (tag: string) => {
    let snippet = '';
    switch (tag) {
      case 'h2':
        snippet = `\n<h2>${pageTitle ? `${pageTitle} Overview` : 'Section Heading'}</h2>\n`;
        break;
      case 'h3':
        snippet = `\n<h3>Key Point</h3>\n`;
        break;
      case 'p':
        snippet = `\n<p>Enter detailed paragraph text here...</p>\n`;
        break;
      case 'strong':
        snippet = ` <strong>Important Note</strong> `;
        break;
      case 'a':
        snippet = ` <a href="/contact-us">Contact our support team</a> `;
        break;
      case 'ul':
        snippet = `\n<ul>\n  <li><strong>Point 1:</strong> Description here.</li>\n  <li><strong>Point 2:</strong> Details here.</li>\n</ul>\n`;
        break;
    }
    setPageContent(prev => prev + snippet);
  };

  const handleSavePage = async () => {
    if (!pageTitle.trim()) {
      toast({ variant: 'destructive', title: 'Title Required', description: 'Please provide a page title.' });
      return;
    }
    const cleanSlug = handleSlugify(pageSlug || pageTitle);
    if (!cleanSlug) {
      toast({ variant: 'destructive', title: 'Slug Required', description: 'Please provide a valid URL slug.' });
      return;
    }

    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const pageData: Partial<CustomPage> = {
        title: pageTitle.trim(),
        slug: cleanSlug,
        content: pageContent.trim(),
        isPublished: pagePublished,
        metaTitle: pageMetaTitle.trim() || `${pageTitle.trim()} | eMotionView`,
        metaDescription: pageMetaDescription.trim(),
        updatedAt: now,
      };

      const docId = cleanSlug;
      const docRef = doc({} as any, 'pages', docId);

      if (!pageToEdit) {
        pageData.createdAt = now;
      }

      await setDoc(docRef, pageData, { merge: true });

      // Trigger automatic sitemap update
      try {
        await fetch('/api/sitemap/regenerate', { method: 'POST' });
      } catch {}

      toast({
        title: pageToEdit ? 'Page Updated' : 'Page Created',
        description: `Page "/${cleanSlug}" is saved and published.`,
      });

      setIsPageDialogOpen(false);
      await loadData();
    } catch (err) {
      console.error('Failed to save page:', err);
      toast({
        variant: 'destructive',
        title: 'Error Saving Page',
        description: 'Could not save the page to database.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePage = async () => {
    if (!pageToDelete) return;
    setIsSaving(true);
    try {
      const docRef = doc({} as any, 'pages', pageToDelete.slug || pageToDelete.id);
      await deleteDoc(docRef);

      try {
        await fetch('/api/sitemap/regenerate', { method: 'POST' });
      } catch {}

      toast({
        title: 'Page Deleted',
        description: `"${pageToDelete.title}" has been deleted.`,
      });
      setPageToDelete(null);
      await loadData();
    } catch (err) {
      console.error('Failed to delete page:', err);
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: 'Could not delete page.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Compass className="h-5 w-5" />
                </div>
                <CardTitle className="text-xl sm:text-2xl font-bold tracking-tight">
                  Menu and Pages
                </CardTitle>
              </div>
              <CardDescription className="text-xs sm:text-sm">
                Control storefront navigation menus, custom links, and content policy pages.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-muted text-xs font-medium text-muted-foreground border">
                  <span>Pages:</span>
                  <strong className="text-foreground">{pages.length}</strong>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-medium border border-blue-500/20">
                  <span>Primary:</span>
                  <strong>{primaryMenu.filter(m => m.isEnabled !== false).length}</strong>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 text-xs font-medium border border-purple-500/20">
                  <span>Secondary:</span>
                  <strong>{secondaryMenu.filter(m => m.isEnabled !== false).length}</strong>
                </div>
              </div>
              <Button onClick={() => handleOpenPageForm()} className="shadow-xs font-semibold cursor-pointer">
                <PlusCircle className="mr-1.5 h-4 w-4" />
                Add New Page
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Main Tabs System */}
      <Tabs value={activeTab} onValueChange={(val: any) => setActiveTab(val)} className="space-y-4">
        <TabsList className="grid grid-cols-3 max-w-lg bg-muted/80 p-1 border">
          <TabsTrigger value="primary" className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
            <PanelTop className="h-3.5 w-3.5" />
            <span>Primary Menu</span>
          </TabsTrigger>
          <TabsTrigger value="secondary" className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
            <MenuIcon className="h-3.5 w-3.5" />
            <span>Secondary Menu</span>
          </TabsTrigger>
          <TabsTrigger value="pages" className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" />
            <span>Pages ({pages.length})</span>
          </TabsTrigger>
        </TabsList>

        {/* ============================================================== */}
        {/* TAB 1: PRIMARY MENU (BEFORE HERO POSTER) */}
        {/* ============================================================== */}
        <TabsContent value="primary" className="space-y-4">
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 border-b border-border/50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <PanelTop className="h-5 w-5 text-primary" />
                    Primary Menu (Before Hero Poster)
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm mt-0.5">
                    Controls the horizontal pill navigation bar placed right before the Hero banner on the storefront.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPrimaryMenu(DEFAULT_PRIMARY_MENU)}
                    className="text-xs cursor-pointer"
                  >
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Reset Presets
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleOpenMenuItemDialog('primary')}
                    className="text-xs cursor-pointer"
                  >
                    <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                    Add Menu Item
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-6 pt-5">
              {/* Storefront Visual Live Preview */}
              <div className="p-4 rounded-xl bg-muted/30 border border-border/70 space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground pb-2 border-b border-border/50">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5 text-primary" />
                    Live Storefront Preview (Before Hero Poster)
                  </span>
                  <span className="italic">Horizontal bar above hero carousel</span>
                </div>
                <div className="pt-2 flex items-center gap-2 flex-wrap">
                  {primaryMenu
                    .filter(item => item.isEnabled !== false)
                    .map(item => (
                      <span
                        key={item.id}
                        className="inline-flex items-center px-3 py-1 rounded-lg border border-blue-500/50 bg-background hover:bg-blue-50/70 text-foreground text-xs sm:text-sm font-medium shadow-2xs"
                      >
                        {item.label}
                      </span>
                    ))}
                  {primaryMenu.filter(item => item.isEnabled !== false).length === 0 && (
                    <span className="text-xs text-muted-foreground italic">
                      No active items. Click &ldquo;Add Menu Item&rdquo; or &ldquo;Reset Presets&rdquo; to populate.
                    </span>
                  )}
                </div>
              </div>

              {/* Menu Items Table */}
              <div className="rounded-lg border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="w-[80px] text-center">Order</TableHead>
                      <TableHead>Label</TableHead>
                      <TableHead>Link Target URL</TableHead>
                      <TableHead className="text-center w-[100px]">Status</TableHead>
                      <TableHead className="text-right pr-4 w-[140px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {primaryMenu.map((item, idx) => (
                      <TableRow key={item.id} className="hover:bg-muted/20">
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              disabled={idx === 0}
                              onClick={() => moveMenuItem('primary', idx, 'up')}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              disabled={idx === primaryMenu.length - 1}
                              onClick={() => moveMenuItem('primary', idx, 'down')}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="font-semibold text-sm">
                          <div className="flex items-center gap-2">
                            <span>{item.label}</span>
                            {item.target === '_blank' && (
                              <Badge variant="outline" className="text-[10px] py-0 px-1 text-muted-foreground">
                                ↗ External
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Link
                            href={item.href}
                            target={item.target || '_self'}
                            className="inline-flex items-center gap-1 text-xs font-mono text-muted-foreground hover:text-primary transition-colors"
                          >
                            <span>{item.href}</span>
                            <ExternalLink className="h-3 w-3 opacity-60" />
                          </Link>
                        </TableCell>
                        <TableCell className="text-center">
                          <Switch
                            checked={item.isEnabled !== false}
                            onCheckedChange={chk => toggleMenuItem('primary', item.id, chk)}
                          />
                        </TableCell>
                        <TableCell className="text-right pr-4">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-amber-500 hover:text-amber-600"
                              onClick={() => handleOpenMenuItemDialog('primary', item)}
                              title="Edit item"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => deleteMenuItem('primary', item.id)}
                              title="Delete item"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>

            <CardFooter className="flex items-center justify-between border-t border-border/50 pt-4 bg-muted/20">
              <span className="text-xs text-muted-foreground">
                Changes will take effect immediately on the storefront upon saving.
              </span>
              <Button onClick={handleSavePrimaryMenu} disabled={isSaving} className="gap-2 cursor-pointer font-bold">
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Primary Menu
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* ============================================================== */}
        {/* TAB 2: SECONDARY MENU (FOOTER COMPANY COLUMN) */}
        {/* ============================================================== */}
        <TabsContent value="secondary" className="space-y-4">
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 border-b border-border/50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <MenuIcon className="h-5 w-5 text-purple-600" />
                    Secondary Menu (Footer Company Column)
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm mt-0.5">
                    Controls the company links column displayed in the website footer.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSecondaryMenu(DEFAULT_SECONDARY_MENU)}
                    className="text-xs cursor-pointer"
                  >
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Reset Presets
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleOpenMenuItemDialog('secondary')}
                    className="text-xs cursor-pointer"
                  >
                    <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                    Add Footer Link
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-6 pt-5">
              {/* Storefront Visual Live Preview */}
              <div className="p-4 rounded-xl bg-[#1e2128] text-gray-200 border border-gray-700/80 space-y-3">
                <div className="flex items-center justify-between text-xs text-gray-400 pb-2 border-b border-gray-700/60">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5 text-purple-400" />
                    Footer Company Column Preview
                  </span>
                  <span className="italic">How it appears on storefront footer</span>
                </div>
                <div className="max-w-xs space-y-2">
                  <h5 className="font-bold text-sm text-white uppercase tracking-wider">COMPANY</h5>
                  <ul className="space-y-1.5 text-xs text-gray-300">
                    {secondaryMenu
                      .filter(item => item.isEnabled !== false)
                      .map(item => (
                        <li key={item.id} className="hover:text-white flex items-center gap-1.5">
                          <span>•</span>
                          <span>{item.label}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              </div>

              {/* Menu Items Table */}
              <div className="rounded-lg border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="w-[80px] text-center">Order</TableHead>
                      <TableHead>Label</TableHead>
                      <TableHead>Link URL</TableHead>
                      <TableHead className="text-center w-[100px]">Status</TableHead>
                      <TableHead className="text-right pr-4 w-[140px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {secondaryMenu.map((item, idx) => (
                      <TableRow key={item.id} className="hover:bg-muted/20">
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              disabled={idx === 0}
                              onClick={() => moveMenuItem('secondary', idx, 'up')}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              disabled={idx === secondaryMenu.length - 1}
                              onClick={() => moveMenuItem('secondary', idx, 'down')}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="font-semibold text-sm">
                          <span>{item.label}</span>
                        </TableCell>
                        <TableCell>
                          <Link
                            href={item.href}
                            target={item.target || '_self'}
                            className="inline-flex items-center gap-1 text-xs font-mono text-muted-foreground hover:text-primary transition-colors"
                          >
                            <span>{item.href}</span>
                            <ExternalLink className="h-3 w-3 opacity-60" />
                          </Link>
                        </TableCell>
                        <TableCell className="text-center">
                          <Switch
                            checked={item.isEnabled !== false}
                            onCheckedChange={chk => toggleMenuItem('secondary', item.id, chk)}
                          />
                        </TableCell>
                        <TableCell className="text-right pr-4">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-amber-500 hover:text-amber-600"
                              onClick={() => handleOpenMenuItemDialog('secondary', item)}
                              title="Edit item"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => deleteMenuItem('secondary', item.id)}
                              title="Delete item"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>

            <CardFooter className="flex items-center justify-between border-t border-border/50 pt-4 bg-muted/20">
              <span className="text-xs text-muted-foreground">
                Changes update both the secondary menu and footer company links immediately.
              </span>
              <Button onClick={handleSaveSecondaryMenu} disabled={isSaving} className="gap-2 cursor-pointer font-bold">
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Secondary Menu
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* ============================================================== */}
        {/* TAB 3: PAGES MANAGEMENT (CRUD) */}
        {/* ============================================================== */}
        <TabsContent value="pages" className="space-y-4">
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 border-b border-border/50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <FileText className="h-5 w-5 text-primary" />
                    Content Policy &amp; Custom Pages
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm mt-0.5">
                    Create, edit, and manage custom HTML pages. Automatically included in sitemap.xml.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative max-w-xs">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Search pages..."
                      value={pageSearchQuery}
                      onChange={e => setPageSearchQuery(e.target.value)}
                      className="h-8 text-xs pl-8 w-[180px] sm:w-[220px]"
                    />
                  </div>
                  <Button size="sm" onClick={() => handleOpenPageForm()} className="gap-1.5 text-xs font-semibold cursor-pointer">
                    <PlusCircle className="h-3.5 w-3.5" />
                    Add Page
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-4">
              {isLoading ? (
                <div className="py-12 flex justify-center items-center">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : (
                <div className="rounded-lg border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead className="w-[300px]">Page Title</TableHead>
                        <TableHead>Storefront URL</TableHead>
                        <TableHead className="text-center w-[120px]">Status</TableHead>
                        <TableHead className="text-right pr-4 w-[140px]">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPages.map(page => (
                        <TableRow key={page.slug} className="hover:bg-muted/20">
                          <TableCell className="font-semibold text-sm">
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4 text-primary shrink-0" />
                              <span>{page.title}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Link
                              href={`/${page.slug}`}
                              target="_blank"
                              className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-primary transition-colors group"
                            >
                              <span>/{page.slug}</span>
                              <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </Link>
                          </TableCell>
                          <TableCell className="text-center">
                            {page.isPublished !== false ? (
                              <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
                                Published
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                Draft
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right pr-4">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-36">
                                <DropdownMenuLabel className="text-xs">Page Actions</DropdownMenuLabel>
                                <DropdownMenuItem asChild>
                                  <Link href={`/${page.slug}`} target="_blank" className="cursor-pointer text-xs">
                                    <Eye className="mr-2 h-3.5 w-3.5 text-muted-foreground" /> View Page
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleOpenPageForm(page)} className="cursor-pointer text-xs">
                                  <Edit className="mr-2 h-3.5 w-3.5 text-amber-500" /> Edit Page
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => setPageToDelete(page)}
                                  className="cursor-pointer text-xs text-destructive focus:text-destructive"
                                >
                                  <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))}
                      {filteredPages.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center py-8 text-muted-foreground text-xs italic">
                            No pages found matching &ldquo;{pageSearchQuery}&rdquo;.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ============================================================== */}
      {/* DIALOG: ADD / EDIT MENU ITEM (Primary or Secondary) */}
      {/* ============================================================== */}
      <Dialog open={isMenuItemDialogOpen} onOpenChange={setIsMenuItemDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              {menuItemToEdit ? 'Edit Menu Item' : `Add ${menuTargetGroup === 'primary' ? 'Primary' : 'Secondary'} Menu Item`}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Configure the navigation label and destination link.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Source Type Selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Link Type</Label>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  variant={menuSourceType === 'custom' ? 'default' : 'outline'}
                  size="sm"
                  className="text-xs h-8"
                  onClick={() => setMenuSourceType('custom')}
                >
                  Custom Link
                </Button>
                <Button
                  type="button"
                  variant={menuSourceType === 'page' ? 'default' : 'outline'}
                  size="sm"
                  className="text-xs h-8"
                  onClick={() => setMenuSourceType('page')}
                >
                  From Page
                </Button>
                <Button
                  type="button"
                  variant={menuSourceType === 'category' ? 'default' : 'outline'}
                  size="sm"
                  className="text-xs h-8"
                  onClick={() => setMenuSourceType('category')}
                >
                  From Category
                </Button>
              </div>
            </div>

            {/* Quick Picker for Pages */}
            {menuSourceType === 'page' && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Select Existing Page</Label>
                <Select
                  onValueChange={slug => {
                    const selected = pages.find(p => p.slug === slug);
                    if (selected) {
                      setMenuLabel(selected.title);
                      setMenuHref(`/${selected.slug}`);
                    }
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Choose a page..." />
                  </SelectTrigger>
                  <SelectContent>
                    {pages.map(p => (
                      <SelectItem key={p.slug} value={p.slug} className="text-xs">
                        {p.title} (/{p.slug})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Quick Picker for Categories */}
            {menuSourceType === 'category' && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Select Product Category</Label>
                <Select
                  onValueChange={permalink => {
                    const selected = categories.find(c => c.permalink === permalink);
                    if (selected) {
                      setMenuLabel(selected.name);
                      setMenuHref(`/category/${selected.permalink}`);
                    }
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Choose a category..." />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map(c => (
                      <SelectItem key={c.permalink} value={c.permalink} className="text-xs">
                        {c.name} (/category/{c.permalink})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Label Input */}
            <div className="space-y-1.5">
              <Label htmlFor="menu-item-label" className="text-xs font-semibold">Menu Label *</Label>
              <Input
                id="menu-item-label"
                value={menuLabel}
                onChange={e => setMenuLabel(e.target.value)}
                placeholder="e.g. Campaign, Trending, Support..."
                className="h-9 text-xs"
              />
            </div>

            {/* Href Input */}
            <div className="space-y-1.5">
              <Label htmlFor="menu-item-href" className="text-xs font-semibold">Destination URL / Path *</Label>
              <Input
                id="menu-item-href"
                value={menuHref}
                onChange={e => setMenuHref(e.target.value)}
                placeholder="e.g. /products, /recommendations, /privacy-policy..."
                className="h-9 text-xs font-mono"
              />
            </div>

            {/* Options */}
            <div className="flex items-center justify-between pt-2 border-t border-border/50">
              <Label htmlFor="menu-new-tab" className="text-xs cursor-pointer">Open in New Tab</Label>
              <Switch id="menu-new-tab" checked={menuOpenInNewTab} onCheckedChange={setMenuOpenInNewTab} />
            </div>

            <div className="flex items-center justify-between pt-1">
              <Label htmlFor="menu-is-enabled" className="text-xs cursor-pointer">Show in Menu</Label>
              <Switch id="menu-is-enabled" checked={menuIsEnabled} onCheckedChange={setMenuIsEnabled} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsMenuItemDialogOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveMenuItemDialog} className="font-semibold">
              {menuItemToEdit ? 'Update Item' : 'Add to Menu'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ============================================================== */}
      {/* DIALOG: ADD / EDIT CONTENT PAGE */}
      {/* ============================================================== */}
      <Dialog open={isPageDialogOpen} onOpenChange={setIsPageDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              {pageToEdit ? `Edit Page: ${pageToEdit.title}` : 'Add New Content Page'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Enter page title, URL permalink, HTML content, and SEO metadata.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Title */}
              <div className="space-y-1.5">
                <Label htmlFor="page-title" className="text-xs font-semibold">Page Title *</Label>
                <Input
                  id="page-title"
                  value={pageTitle}
                  onChange={e => handlePageTitleChange(e.target.value)}
                  placeholder="e.g. About Us, Affiliate Program..."
                  className="h-9 text-xs"
                />
              </div>

              {/* Slug */}
              <div className="space-y-1.5">
                <Label htmlFor="page-slug" className="text-xs font-semibold">URL Slug / Permalink *</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-mono">
                    /
                  </span>
                  <Input
                    id="page-slug"
                    value={pageSlug}
                    onChange={e => setPageSlug(e.target.value)}
                    placeholder="about-us"
                    className="h-9 text-xs font-mono pl-6"
                  />
                </div>
              </div>
            </div>

            {/* Status Switch */}
            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/20">
              <div className="space-y-0.5">
                <Label htmlFor="page-published" className="text-xs font-semibold cursor-pointer">
                  Published Status
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Published pages are accessible on the storefront and indexed in sitemap.xml.
                </p>
              </div>
              <Switch id="page-published" checked={pagePublished} onCheckedChange={setPagePublished} />
            </div>

            {/* Content Editor with Quick Toolbar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Page HTML Content</Label>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant={!isContentPreview ? 'secondary' : 'ghost'}
                    size="sm"
                    className="h-6 text-[11px] px-2"
                    onClick={() => setIsContentPreview(false)}
                  >
                    <Code className="h-3 w-3 mr-1" /> Edit Code
                  </Button>
                  <Button
                    type="button"
                    variant={isContentPreview ? 'secondary' : 'ghost'}
                    size="sm"
                    className="h-6 text-[11px] px-2"
                    onClick={() => setIsContentPreview(true)}
                  >
                    <Eye className="h-3 w-3 mr-1" /> Live Preview
                  </Button>
                </div>
              </div>

              {/* Quick HTML Insert Toolbar */}
              <div className="flex flex-wrap items-center gap-1.5 py-1 px-3 border rounded-t-lg bg-muted/40">
                <span className="text-[11px] font-medium text-muted-foreground mr-1">Insert Tag:</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleInsertHtmlTag('h2')}
                  className="h-6 px-2 text-[11px] font-mono hover:bg-muted"
                >
                  + &lt;h2&gt;
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleInsertHtmlTag('h3')}
                  className="h-6 px-2 text-[11px] font-mono hover:bg-muted"
                >
                  + &lt;h3&gt;
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleInsertHtmlTag('p')}
                  className="h-6 px-2 text-[11px] font-mono hover:bg-muted"
                >
                  + &lt;p&gt;
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleInsertHtmlTag('strong')}
                  className="h-6 px-2 text-[11px] font-mono hover:bg-muted"
                >
                  + &lt;strong&gt;
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleInsertHtmlTag('a')}
                  className="h-6 px-2 text-[11px] font-mono hover:bg-muted"
                >
                  + &lt;a&gt;
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleInsertHtmlTag('ul')}
                  className="h-6 px-2 text-[11px] font-mono hover:bg-muted"
                >
                  + &lt;ul&gt;
                </Button>
              </div>

              {/* Editor vs Live Preview */}
              {isContentPreview ? (
                <div className="min-h-[220px] max-h-[380px] overflow-y-auto p-4 rounded-b-lg border border-t-0 bg-background text-sm space-y-4 leading-relaxed text-black dark:text-neutral-100">
                  <div
                    className="w-full max-w-none space-y-4
                      [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-black dark:[&_h2]:text-white [&_h2]:mt-6 [&_h2]:pb-2 [&_h2]:border-b [&_h2]:border-border/80 [&_h2]:mb-3
                      [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-black dark:[&_h3]:text-white [&_h3]:mt-4 [&_h3]:pb-1.5 [&_h3]:border-b [&_h3]:border-border/70 [&_h3]:mb-2
                      [&_p]:mb-3 [&_p]:leading-relaxed
                      [&_strong]:font-semibold [&_strong]:text-black dark:[&_strong]:text-white
                      [&_a]:text-primary [&_a]:underline
                      [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5"
                    dangerouslySetInnerHTML={{ __html: sanitizeClientHtml(pageContent || '<p class="text-muted-foreground italic">No content yet.</p>') }}
                  />
                </div>
              ) : (
                <Textarea
                  value={pageContent}
                  onChange={e => setPageContent(e.target.value)}
                  rows={9}
                  placeholder="Enter HTML markup for your custom page (e.g. <h2>Welcome</h2>, <p>Page content...</p>)..."
                  className="font-mono text-xs rounded-t-none border-t-0"
                />
              )}
            </div>

            {/* SEO Metadata */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border/50">
              <div className="space-y-1.5">
                <Label htmlFor="page-meta-title" className="text-xs font-semibold">SEO Browser Title</Label>
                <Input
                  id="page-meta-title"
                  value={pageMetaTitle}
                  onChange={e => setPageMetaTitle(e.target.value)}
                  placeholder="Leave empty to use page title"
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="page-meta-desc" className="text-xs font-semibold">SEO Meta Description</Label>
                <Input
                  id="page-meta-desc"
                  value={pageMetaDescription}
                  onChange={e => setPageMetaDescription(e.target.value)}
                  placeholder="Brief summary for search engines"
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsPageDialogOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSavePage} disabled={isSaving} className="font-bold gap-2">
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {pageToEdit ? 'Save Changes' : 'Create Page'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ============================================================== */}
      {/* ALERT DIALOG: DELETE CONFIRMATION */}
      {/* ============================================================== */}
      <AlertDialog open={!!pageToDelete} onOpenChange={open => !open && setPageToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the page &ldquo;{pageToDelete?.title}&rdquo; (/{pageToDelete?.slug}).
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeletePage} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete Page
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
