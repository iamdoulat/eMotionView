

"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { sanitizeClientHtml } from '@/lib/security';
import { GripVertical, Loader2, PlusCircle, Edit, Trash2, RotateCcw, Save, Eye, EyeOff, FileCode, LayoutGrid, RefreshCw, ExternalLink, Tags } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { collection, doc, getDoc, getDocs, setDoc } from '@/lib/db';
import { uploadFile, getFileUrl } from '@/lib/r2';
import { defaultHomepageSections, type Section, predefinedProductGrids, type Category, type PromoBanner, type SingleBanner, defaultFeaturesBar, type FeatureItem, defaultHomepageAboutHtml, defaultHomepageProductGridSettings, type HomepageProductGridSettings, type ProductCardStyle } from '@/lib/placeholder-data';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuPortal } from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';



const predefinedSections: Section[] = [
  { id: 'featured-categories-tpl', name: "Featured Categories Carousel", type: 'featured-categories', content: defaultHomepageSections.find(s => s.type === 'featured-categories')?.content || [] },
  { id: 'promo-banner-pair-tpl', name: "Promo Banner Pair (800x400)", type: 'promo-banner-pair', content: defaultHomepageSections.find(s => s.type === 'promo-banner-pair')?.content || [] },
  { id: 'single-banner-large-tpl', name: "Single Banner Large (1200x150)", type: 'single-banner-large', content: defaultHomepageSections.find(s => s.type === 'single-banner-large')?.content || {} },
];


function SortableItem({ id, children }: { id: string, children: React.ReactNode }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-4 bg-background p-4 border rounded-md shadow-sm">
      <div {...attributes} {...listeners} className="cursor-grab p-2">
        <GripVertical className="h-5 w-5 text-muted-foreground" />
      </div>
      {children}
    </div>
  );
}

export default function HomepageLayoutPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [sections, setSections] = useState<Section[]>([]);
  const [productCategories, setProductCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [sectionToEdit, setSectionToEdit] = useState<Section | null>(null);

  // State for the edit dialog
  const [editedName, setEditedName] = useState("");
  const [editedLink, setEditedLink] = useState("");
  const [newImageFile, setNewImageFile] = useState<File | null>(null);
  const [selectedCategory, setSelectedCategory] = useState("");

  const [promoBannerData, setPromoBannerData] = useState<{ link: string, file: File | null }[]>([]);

  const [sectionToDelete, setSectionToDelete] = useState<Section | null>(null);

  // Explore Popular Categories visibility controls
  const [disabledExploreIds, setDisabledExploreIds] = useState<string[]>([]);
  const [savedDisabledExploreIds, setSavedDisabledExploreIds] = useState<string[]>([]);
  const [isSavingExplore, setIsSavingExplore] = useState(false);
  const [isRefreshingCategories, setIsRefreshingCategories] = useState(false);

  // Homepage Product Grid settings (cards per row, rows, auto/manual sizing)
  const [productGridSettings, setProductGridSettings] = useState<HomepageProductGridSettings>(defaultHomepageProductGridSettings);
  const [savedGridSettings, setSavedGridSettings] = useState<HomepageProductGridSettings>(defaultHomepageProductGridSettings);
  const [isSavingGrid, setIsSavingGrid] = useState(false);
  const isGridDirty = JSON.stringify(productGridSettings) !== JSON.stringify(savedGridSettings);

  // Features bar (animated trust badges on home page)
  const [featuresBar, setFeaturesBar] = useState<FeatureItem[]>(defaultFeaturesBar);
  const [featureFiles, setFeatureFiles] = useState<{ [key: number]: File }>({});
  const [featurePreviews, setFeaturePreviews] = useState<{ [key: number]: string }>({});
  const [isSavingFeatures, setIsSavingFeatures] = useState(false);

  // Homepage About & SEO Content (HTML Section on home page only)
  const [aboutContent, setAboutContent] = useState<string>(defaultHomepageAboutHtml);
  const [aboutEnabled, setAboutEnabled] = useState<boolean>(true);
  const [isSavingAbout, setIsSavingAbout] = useState<boolean>(false);
  const [previewAbout, setPreviewAbout] = useState<boolean>(false);
  const [previewProductImage, setPreviewProductImage] = useState<string>('');

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const sectionsDocRef = doc({} as any, 'public_content', 'homepage');
        const categoriesCollectionRef = collection('categories');

        const [sectionsSnap, categoriesSnap, productsSnap] = await Promise.all([
          getDoc(sectionsDocRef),
          getDocs(categoriesCollectionRef),
          getDocs(collection('products')).catch(() => null),
        ]);

        if (productsSnap && !productsSnap.empty) {
          for (const pDoc of productsSnap.docs) {
            const pData = pDoc.data() as any;
            const img = pData?.images?.[0] || pData?.image || '';
            if (img && typeof img === 'string') {
              setPreviewProductImage(img);
              break;
            }
          }
        }

        if (sectionsSnap.exists()) {
          const data = sectionsSnap.data();
          if (data?.sections) {
            setSections(data.sections);
          } else {
            setSections(defaultHomepageSections);
          }
          if (data?.featuresBar && Array.isArray(data.featuresBar) && data.featuresBar.length > 0) {
            setFeaturesBar(data.featuresBar);
          } else {
            setFeaturesBar(defaultFeaturesBar);
          }
          if (data?.productGridSettings) {
            const loadedGrid = {
              ...defaultHomepageProductGridSettings,
              ...data.productGridSettings,
            };
            setProductGridSettings(loadedGrid);
            setSavedGridSettings(loadedGrid);
          } else {
            setProductGridSettings(defaultHomepageProductGridSettings);
            setSavedGridSettings(defaultHomepageProductGridSettings);
          }
          if (data?.aboutSection) {
            setAboutContent(data.aboutSection.content ?? defaultHomepageAboutHtml);
            setAboutEnabled(data.aboutSection.enabled !== false);
          } else if (data?.aboutHtml) {
            setAboutContent(data.aboutHtml);
            setAboutEnabled(true);
          } else {
            setAboutContent(defaultHomepageAboutHtml);
            setAboutEnabled(true);
          }
        } else {
          setSections(defaultHomepageSections);
          setFeaturesBar(defaultFeaturesBar);
          setAboutContent(defaultHomepageAboutHtml);
          setAboutEnabled(true);
        }

        const categoryList = categoriesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category));
        const liveIds = new Set(categoryList.map((c) => String(c.id)));
        setProductCategories(categoryList);

        if (sectionsSnap.exists()) {
          const data = sectionsSnap.data();
          if (Array.isArray(data?.exploreCategories?.disabledIds)) {
            const pruned = data.exploreCategories.disabledIds
              .map((id: any) => String(id))
              .filter((id: string) => liveIds.has(id));
            setDisabledExploreIds(pruned);
            setSavedDisabledExploreIds(pruned);
          } else {
            const initialDisabled = categoryList
              .filter((c) => c.showInMenu === false && !c.isFeatured)
              .map((c) => String(c.id));
            setDisabledExploreIds(initialDisabled);
            setSavedDisabledExploreIds(initialDisabled);
          }
        } else {
          setDisabledExploreIds([]);
          setSavedDisabledExploreIds([]);
        }

      } catch (error) {
        console.error("Failed to fetch homepage data:", error);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not load homepage layout or categories. Check Firestore rules.' });
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [toast]);

  const refreshCategoriesList = useCallback(async (showToast = false) => {
    setIsRefreshingCategories(true);
    try {
      const categoriesSnap = await getDocs(collection('categories'));
      const categoryList = categoriesSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Category));
      const liveIds = new Set(categoryList.map((c) => String(c.id)));
      setProductCategories(categoryList);
      // Automatically prune any deleted categories from disabled lists
      setDisabledExploreIds((prev) => prev.filter((id) => liveIds.has(id)));
      setSavedDisabledExploreIds((prev) => prev.filter((id) => liveIds.has(id)));
      if (showToast) {
        toast({ title: 'Categories Refreshed', description: `Loaded ${categoryList.length} categories.` });
      }
    } catch {
      if (showToast) {
        toast({ variant: 'destructive', title: 'Refresh Failed', description: 'Could not reload categories list.' });
      }
    } finally {
      setIsRefreshingCategories(false);
    }
  }, [toast]);

  // Keep category list automatically synced when returning from /admin/products/categories
  useEffect(() => {
    const onFocus = () => {
      void refreshCategoriesList(false);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshCategoriesList]);

  const sortedExploreCategories = useMemo(() => {
    return [...productCategories].sort((a, b) => {
      if (a.isFeatured && !b.isFeatured) return -1;
      if (!a.isFeatured && b.isFeatured) return 1;
      const orderA = a.order ?? 0;
      const orderB = b.order ?? 0;
      if (orderA !== orderB) return orderA - orderB;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [productCategories]);

  const liveCategoryIdSet = useMemo(
    () => new Set(productCategories.map((c) => String(c.id))),
    [productCategories]
  );

  const normalizedDisabledExploreIds = useMemo(
    () => [...new Set(disabledExploreIds.filter((id) => liveCategoryIdSet.has(id)))].sort(),
    [disabledExploreIds, liveCategoryIdSet]
  );

  const normalizedSavedExploreIds = useMemo(
    () => [...new Set(savedDisabledExploreIds.filter((id) => liveCategoryIdSet.has(id)))].sort(),
    [savedDisabledExploreIds, liveCategoryIdSet]
  );

  const isExploreDirty =
    JSON.stringify(normalizedDisabledExploreIds) !== JSON.stringify(normalizedSavedExploreIds);

  const enabledExploreCount = productCategories.length - normalizedDisabledExploreIds.length;

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleSave = async (newSections: Section[], successMessage: string) => {
    setIsSaving(true);
    try {
      const docRef = doc({} as any, 'public_content', 'homepage');
      await setDoc(docRef, {
        sections: newSections,
        productGridSettings,
        exploreCategories: { disabledIds: normalizedDisabledExploreIds },
      }, { merge: true });
      setSections(newSections); // Update local state after successful save
      setSavedDisabledExploreIds(normalizedDisabledExploreIds);
      router.refresh();
      toast({ title: 'Success', description: successMessage });
    } catch (error) {
      console.error("Error saving layout:", error);
      toast({ variant: 'destructive', title: 'Save Failed', description: 'Could not save the new layout.' });
    } finally {
      setIsSaving(false);
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = sections.findIndex((item) => item.id === active.id);
      const newIndex = sections.findIndex((item) => item.id === over.id);
      const newOrder = arrayMove(sections, oldIndex, newIndex);

      handleSave(newOrder, 'Homepage layout reordered.');
    }
  };

  const handleAddNewSection = (section: Section, category?: string) => {
    const newSection = {
      ...section,
      id: `${section.type}-${Date.now()}` // Ensure unique ID
    };

    if (section.type === 'product-grid' && category) {
      newSection.name = `${category} Products`;
      newSection.content = { category: category };
    }

    const newSections = [...sections, newSection];
    handleSave(newSections, `Added new section: ${newSection.name}.`);
  };


  const handleOpenEditDialog = (section: Section) => {
    setSectionToEdit(section);
    setEditedName(section.name);

    if (section.type === 'product-grid') {
      setSelectedCategory(section.content?.category || "");
    } else if (section.type === 'single-banner-large') {
      setEditedLink(section.content?.link || "");
    } else if (section.type === 'promo-banner-pair') {
      const banners = section.content as PromoBanner[];
      setPromoBannerData(banners.map(b => ({ link: b.link || "", file: null })));
    }

    setIsFormOpen(true);
  };

  const handleUpdateSection = async () => {
    if (!sectionToEdit) return;
    setIsSaving(true);

    let updatedContent = sectionToEdit.content;

    try {
      if (sectionToEdit.type === 'single-banner-large' && newImageFile) {
        const path = `homepage/banners/${Date.now()}-${newImageFile.name}`;
        await uploadFile(path, newImageFile, newImageFile.type);
        const imageUrl = await getFileUrl(path);
        updatedContent = { ...updatedContent, image: imageUrl };
      } else if (sectionToEdit.type === 'promo-banner-pair') {
        const existingBanners = sectionToEdit.content as PromoBanner[];
        const updatedBanners = await Promise.all(
          promoBannerData.map(async (banner, index) => {
            const existingBanner = existingBanners[index];
            let imageUrl = existingBanner?.image || '';
            if (banner.file) {
              const path = `homepage/banners/${Date.now()}-${banner.file.name}`;
              await uploadFile(path, banner.file, banner.file.type);
              imageUrl = await getFileUrl(path);
            }
            return { ...(existingBanner || {}), id: existingBanner?.id || `promo-${index}`, link: banner.link, image: imageUrl };
          })
        );
        updatedContent = updatedBanners;
      }

      const updatedSectionData: Partial<Section> = { name: editedName.trim() };
      if (sectionToEdit.type === 'product-grid') {
        if (!selectedCategory) {
          toast({ variant: 'destructive', title: 'Error', description: 'Please select a category.' });
          setIsSaving(false);
          return;
        }
        updatedSectionData.content = { category: selectedCategory };
      } else if (sectionToEdit.type === 'single-banner-large') {
        updatedSectionData.content = { ...updatedContent, link: editedLink };
      } else if (sectionToEdit.type === 'promo-banner-pair') {
        updatedSectionData.content = updatedContent;
      }

      const updatedSections = sections.map(s =>
        s.id === sectionToEdit.id ? { ...s, ...updatedSectionData } : s
      );

      await handleSave(updatedSections, `Section "${editedName.trim()}" updated.`);

      setIsFormOpen(false);
      setSectionToEdit(null);
      setNewImageFile(null);
      setPromoBannerData([]);
    } catch (error) {
      console.error("Error updating section:", error);
      toast({ variant: 'destructive', title: 'Update Failed', description: 'Could not update the section.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSection = async () => {
    if (!sectionToDelete) return;
    const updatedSections = sections.filter(s => s.id !== sectionToDelete.id);
    await handleSave(updatedSections, `Section "${sectionToDelete.name}" deleted.`);
    setSectionToDelete(null);
  };

  const handlePromoBannerFileChange = (index: number, file: File | null) => {
    setPromoBannerData(prev => prev.map((item, i) => i === index ? { ...item, file } : item));
  };

  const handleFeatureTextChange = (index: number, field: keyof FeatureItem, value: string) => {
    setFeaturesBar(prev => {
      const next = [...prev];
      if (next[index]) {
        next[index] = { ...next[index], [field]: value };
      }
      return next;
    });
  };

  const handleFeatureFileChange = (index: number, file: File | null) => {
    if (!file) return;
    setFeatureFiles(prev => ({ ...prev, [index]: file }));
    const preview = URL.createObjectURL(file);
    setFeaturePreviews(prev => ({ ...prev, [index]: preview }));
  };

  const handleSaveFeatures = async () => {
    setIsSavingFeatures(true);
    try {
      const updatedFeatures = [...featuresBar];

      for (const [indexStr, file] of Object.entries(featureFiles)) {
        const idx = parseInt(indexStr, 10);
        if (file && updatedFeatures[idx]) {
          const path = `homepage/features/${Date.now()}-${file.name}`;
          await uploadFile(path, file, file.type);
          const imageUrl = await getFileUrl(path);
          updatedFeatures[idx] = {
            ...updatedFeatures[idx],
            image: imageUrl,
          };
        }
      }

      const docRef = doc({} as any, 'public_content', 'homepage');
      await setDoc(docRef, { featuresBar: updatedFeatures }, { merge: true });

      setFeaturesBar(updatedFeatures);
      setFeatureFiles({});
      setFeaturePreviews({});
      toast({ title: 'Success', description: 'Homepage feature cards updated successfully.' });
    } catch (error) {
      console.error('Error saving features bar:', error);
      toast({ variant: 'destructive', title: 'Save Failed', description: 'Could not save homepage feature cards.' });
    } finally {
      setIsSavingFeatures(false);
    }
  };

  const handleResetFeatures = () => {
    setFeaturesBar(defaultFeaturesBar);
    setFeatureFiles({});
    setFeaturePreviews({});
    toast({ title: 'Reset to Defaults', description: 'Click "Save Features" to persist default cards.' });
  };

  const handleSaveProductGrid = async (overrideStyle?: ProductCardStyle) => {
    setIsSavingGrid(true);
    try {
      const sanitized: HomepageProductGridSettings = {
        sizingMode: productGridSettings.sizingMode === 'manual' ? 'manual' : 'auto',
        cardsPerRow: Math.max(2, Math.min(8, Number(productGridSettings.cardsPerRow) || 6)),
        rows: Math.max(1, Math.min(6, Number(productGridSettings.rows) || 1)),
        cardWidth: Math.max(140, Math.min(440, Number(productGridSettings.cardWidth) || 220)),
        cardHeight: Math.max(240, Math.min(600, Number(productGridSettings.cardHeight) || 340)),
        cardStyle: overrideStyle || productGridSettings.cardStyle || 'current',
      };
      const docRef = doc({} as any, 'public_content', 'homepage');
      await setDoc(docRef, { productGridSettings: sanitized }, { merge: true });
      setProductGridSettings(sanitized);
      setSavedGridSettings(sanitized);
      router.refresh();
      toast({ title: 'Success', description: 'Homepage product grid settings saved and applied.' });
    } catch (error: any) {
      console.error('Error saving product grid settings:', error);
      toast({ variant: 'destructive', title: 'Save Failed', description: error?.message || 'Could not save product grid settings.' });
    } finally {
      setIsSavingGrid(false);
    }
  };

  const handleResetProductGrid = () => {
    setProductGridSettings(defaultHomepageProductGridSettings);
    toast({ title: 'Reset to Defaults', description: 'Click "Save Grid Settings" to persist default values.' });
  };

  const handleToggleExploreCategory = (categoryId: string, enabled: boolean) => {
    const idStr = String(categoryId);
    setDisabledExploreIds((prev) => {
      if (enabled) {
        return prev.filter((id) => id !== idStr);
      }
      return prev.includes(idStr) ? prev : [...prev, idStr];
    });
  };

  const handleEnableAllExplore = () => {
    setDisabledExploreIds([]);
  };

  const handleDisableAllExplore = () => {
    setDisabledExploreIds(productCategories.map((c) => String(c.id)));
  };

  const handleSaveExploreCategories = async () => {
    setIsSavingExplore(true);
    try {
      const prunedDisabled = normalizedDisabledExploreIds;
      const docRef = doc({} as any, 'public_content', 'homepage');
      await setDoc(docRef, { exploreCategories: { disabledIds: prunedDisabled } }, { merge: true });
      setDisabledExploreIds(prunedDisabled);
      setSavedDisabledExploreIds(prunedDisabled);
      router.refresh();
      toast({ title: 'Success', description: 'Explore Popular Categories visibility saved.' });
    } catch (error: any) {
      console.error('Error saving explore categories settings:', error);
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: error?.message || 'Could not save Explore Popular Categories settings.',
      });
    } finally {
      setIsSavingExplore(false);
    }
  };

  const handleSaveAbout = async () => {
    setIsSavingAbout(true);
    try {
      const docRef = doc({} as any, 'public_content', 'homepage');
      await setDoc(docRef, {
        aboutSection: {
          enabled: aboutEnabled,
          content: aboutContent,
        },
        aboutHtml: aboutContent,
      }, { merge: true });
      toast({
        title: 'HTML Section Saved',
        description: 'Homepage about text paragraph updated successfully.',
      });
    } catch (error: any) {
      console.error('Error saving about section:', error);
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: error?.message || 'Could not save homepage about section.',
      });
    } finally {
      setIsSavingAbout(false);
    }
  };

  const handleResetAbout = () => {
    if (confirm("Reset the HTML content to the default Authorized Gadget Distributor text?")) {
      setAboutContent(defaultHomepageAboutHtml);
      toast({ title: 'Reset to Defaults', description: 'Click "Save HTML Section" to persist changes.' });
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Homepage Layout</CardTitle>
              <CardDescription>Drag and drop to reorder the sections on your homepage.</CardDescription>
            </div>
            <div className='flex items-center gap-2'>
              {isSaving && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Saving...</div>}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Add Section
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>Product Grid</DropdownMenuSubTrigger>
                    <DropdownMenuPortal>
                      <DropdownMenuSubContent>
                        {productCategories.map(cat => (
                          <DropdownMenuItem key={cat.id} onClick={() => handleAddNewSection(predefinedProductGrids[0], cat.name)}>
                            Add "{cat.name}" Grid
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuSubContent>
                    </DropdownMenuPortal>
                  </DropdownMenuSub>
                  {predefinedSections.map(section => (
                    <DropdownMenuItem key={section.id} onClick={() => handleAddNewSection(section)}>
                      {section.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
            </div>
          ) : sections.length > 0 ? (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={sections.map(s => s.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-4">
                  {sections.map((section) => (
                    <SortableItem key={section.id} id={section.id}>
                      <div className="flex-1">
                        <p className="font-medium">{section.name}</p>
                        <p className="text-sm text-muted-foreground">Type: {section.type}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => handleOpenEditDialog(section)}>
                          <Edit className="mr-2 h-4 w-4" /> Edit
                        </Button>
                        <Button variant="destructive" size="sm" onClick={() => setSectionToDelete(section)}>
                          <Trash2 className="mr-2 h-4 w-4" /> Delete
                        </Button>
                      </div>
                    </SortableItem>
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <div className="text-center py-12 text-muted-foreground">No sections found. Add one to get started.</div>
          )}
        </CardContent>
      </Card>

      {/* Explore Popular Categories Visibility Controls (Before Homepage Product Grid Settings) */}
      <Card className="mt-8">
        <CardHeader>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 shrink-0 mt-0.5">
                <Tags className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle>Explore Popular Categories</CardTitle>
                  <Badge variant="secondary">
                    {enabledExploreCount} / {productCategories.length} Enabled
                  </Badge>
                  {isExploreDirty ? (
                    <Badge variant="outline" className="border-amber-500/60 text-amber-600 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/30">
                      Unsaved Changes
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="border-emerald-500/50 text-emerald-600 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30">
                      Saved
                    </Badge>
                  )}
                </div>
                <CardDescription className="mt-1">
                  Enable or disable which categories display in the &ldquo;Explore Popular Categories&rdquo; carousel on the homepage. Automatically syncs when categories are added, edited, or deleted.
                </CardDescription>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refreshCategoriesList(true)}
                disabled={isRefreshingCategories || isSavingExplore}
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRefreshingCategories ? 'animate-spin' : ''}`} />
                Sync Categories
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleEnableAllExplore}
                disabled={isSavingExplore || productCategories.length === 0}
              >
                Enable All
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDisableAllExplore}
                disabled={isSavingExplore || productCategories.length === 0}
              >
                Disable All
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveExploreCategories}
                disabled={isSavingExplore}
              >
                {isSavingExplore ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" /> Save Categories
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
            </div>
          ) : sortedExploreCategories.length === 0 ? (
            <div className="text-center py-8 border border-dashed rounded-xl text-sm text-muted-foreground space-y-2">
              <p>No product categories found in database.</p>
              <Link href="/admin/products/categories" className="inline-flex items-center gap-1 text-primary font-medium hover:underline">
                Add Categories <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {sortedExploreCategories.map((cat) => {
                const catId = String(cat.id);
                const isEnabled = !disabledExploreIds.includes(catId);
                const thumb = (cat.image && cat.image.trim()) || (cat.banner && cat.banner.trim()) || 'https://placehold.co/96x96.png';

                return (
                  <div
                    key={catId}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                      isEnabled
                        ? 'bg-card border-border/80'
                        : 'bg-muted/30 border-border/50 opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-11 w-11 rounded-full border bg-background overflow-hidden flex items-center justify-center shrink-0 p-1">
                        <Image
                          src={thumb}
                          alt={cat.name}
                          width={40}
                          height={40}
                          unoptimized
                          className="h-full w-full object-contain rounded-full"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-medium truncate">{cat.name}</p>
                          {cat.isFeatured && (
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                              Featured
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate">/{cat.permalink}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-xs font-medium ${isEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`}>
                        {isEnabled ? 'Visible' : 'Hidden'}
                      </span>
                      <Switch
                        checked={isEnabled}
                        onCheckedChange={(checked) => handleToggleExploreCategory(catId, checked)}
                        aria-label={`Toggle ${cat.name} in Explore Popular Categories`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t text-xs text-muted-foreground">
            <span>
              Want to add, rename, change icon, or delete categories?{' '}
              <Link href="/admin/products/categories" className="inline-flex items-center gap-1 text-primary font-semibold hover:underline">
                Manage Product Categories <ExternalLink className="h-3 w-3" />
              </Link>
            </span>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveExploreCategories}
              disabled={isSavingExplore}
              className="self-end sm:self-auto"
            >
              {isSavingExplore ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" /> Save Categories
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Homepage Product Grid Settings (Before Homepage Feature Cards) */}
      <Card className="mt-8">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 shrink-0 mt-0.5">
                <LayoutGrid className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle>Homepage Product Grid Settings</CardTitle>
                  {isGridDirty ? (
                    <Badge variant="outline" className="border-amber-500/60 text-amber-600 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/30">
                      Unsaved Changes
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="border-emerald-500/50 text-emerald-600 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30">
                      Saved
                    </Badge>
                  )}
                </div>
                <CardDescription className="mt-1">
                  Control how many product cards and lines appear per grid section, and choose between automatic column-based sizing or manual card dimensions.
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetProductGrid}
                disabled={isSavingGrid}
              >
                <RotateCcw className="mr-2 h-4 w-4" /> Reset to Defaults
              </Button>
              <Button
                size="sm"
                onClick={() => void handleSaveProductGrid()}
                disabled={isSavingGrid}
              >
                {isSavingGrid ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" /> Save Grid Settings
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Product Grid Style Selector */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-sm font-semibold">Product Grid Style (Live UI Preview)</Label>
              <span className="text-xs text-muted-foreground">
                Active:{' '}
                <strong className="text-foreground">
                  {productGridSettings.cardStyle === 'style2'
                    ? 'Style 2'
                    : productGridSettings.cardStyle === 'style3'
                    ? 'Style 3'
                    : productGridSettings.cardStyle === 'style4'
                    ? 'Style 4'
                    : 'UI Style 1 (Current)'}
                </strong>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {([
                {
                  id: 'current',
                  label: 'UI Style 1 (Current)',
                  desc: 'Clean white frame, -31% pill, quick view, 5-star & round cart.',
                },
                {
                  id: 'style2',
                  label: 'Style 2',
                  desc: 'Edge-to-edge photo, size pills & Order Now.',
                },
                {
                  id: 'style3',
                  label: 'Style 3',
                  desc: 'New Arrival / Save % tag, orange price & Add To Cart.',
                },
                {
                  id: 'style4',
                  label: 'Style 4',
                  desc: 'Floating icons, brand tag & Add / Buy Now.',
                },
              ] as { id: ProductCardStyle; label: string; desc: string }[]).map((styleOption) => {
                const activeStyle = productGridSettings.cardStyle === 'style1' ? 'current' : (productGridSettings.cardStyle || 'current');
                const isSelected = activeStyle === styleOption.id;
                return (
                  <button
                    key={styleOption.id}
                    type="button"
                    onClick={() => {
                      setProductGridSettings((prev) => ({ ...prev, cardStyle: styleOption.id }));
                      void handleSaveProductGrid(styleOption.id);
                    }}
                    className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-3 min-h-[295px] ${
                      isSelected
                        ? 'border-purple-600 bg-purple-50/70 dark:bg-purple-950/30 ring-2 ring-purple-600/20'
                        : 'border-border hover:border-purple-300 bg-background'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-semibold text-xs sm:text-sm">{styleOption.label}</span>
                      <Badge
                        variant={isSelected ? 'default' : 'secondary'}
                        className="text-[10px] px-1.5 py-0"
                      >
                        {isSelected ? 'Active' : 'Select'}
                      </Badge>
                    </div>

                    {/* Mini Visual Card Preview */}
                    <div className="w-full flex-1 rounded-lg border border-border/80 bg-card p-2.5 shadow-2xs pointer-events-none flex flex-col justify-between">
                      {styleOption.id === 'current' && (
                        <div className="space-y-2 flex-1 flex flex-col justify-between">
                          <div className="flex items-center justify-between">
                            <span className="rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 px-1.5 py-0.5 text-[8px] font-bold text-white">-31%</span>
                            <div className="flex gap-1">
                              <span className="h-3.5 w-3.5 rounded-full border bg-muted/60" />
                              <span className="h-3.5 w-3.5 rounded-full border bg-muted/60" />
                            </div>
                          </div>
                          <div className="h-28 rounded bg-secondary/35 flex items-center justify-center overflow-hidden p-1.5">
                            {previewProductImage ? (
                              <img src={previewProductImage} alt="Preview" className="h-full w-full object-contain" />
                            ) : (
                              <div className="h-12 w-12 rounded-md bg-slate-300/80 dark:bg-slate-600" />
                            )}
                          </div>
                          <div className="border-t pt-1.5 space-y-1">
                            <div className="h-2.5 w-4/5 rounded bg-foreground/75" />
                            <div className="flex items-center justify-between pt-0.5">
                              <div>
                                <div className="text-[11px] font-extrabold text-primary leading-none">৳4,399</div>
                                <div className="text-[8px] text-amber-400 leading-tight">★★★★★ (1)</div>
                              </div>
                              <span className="h-5 w-5 rounded-full bg-primary inline-block" />
                            </div>
                          </div>
                        </div>
                      )}

                      {styleOption.id === 'style2' && (
                        <div className="space-y-2 flex-1 flex flex-col justify-between">
                          <div className="h-28 -mx-2.5 -mt-2.5 rounded-t-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden">
                            {previewProductImage ? (
                              <img src={previewProductImage} alt="Preview" className="h-full w-full object-cover" />
                            ) : (
                              <div className="h-14 w-12 rounded bg-slate-400/70 dark:bg-slate-500" />
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <div className="h-2.5 w-4/5 rounded bg-foreground/80" />
                            <div className="flex items-baseline gap-1">
                              <span className="text-[11px] font-extrabold text-foreground">৳450</span>
                              <span className="text-[8px] line-through text-muted-foreground">৳550</span>
                            </div>
                            <div className="grid grid-cols-4 gap-0.5">
                              {['M', 'L', 'XL', 'XXL'].map((s) => (
                                <span key={s} className="rounded border text-center text-[7px] py-0.5 font-medium">{s}</span>
                              ))}
                            </div>
                            <div className="h-5 rounded bg-emerald-900 text-[8px] font-bold text-white flex items-center justify-center">
                              Order Now
                            </div>
                          </div>
                        </div>
                      )}

                      {styleOption.id === 'style3' && (
                        <div className="space-y-2 flex-1 flex flex-col justify-between">
                          <div className="relative h-28 rounded bg-white border border-border/40 flex items-center justify-center overflow-hidden p-1.5">
                            <span className="absolute top-1.5 left-1.5 z-10 rounded bg-orange-500 px-1.5 py-0.5 text-[7px] font-bold text-white">New Arrival</span>
                            {previewProductImage ? (
                              <img src={previewProductImage} alt="Preview" className="h-full w-full object-contain" />
                            ) : (
                              <div className="h-12 w-12 rounded bg-amber-200/80" />
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <div className="h-2.5 w-4/5 rounded bg-foreground/75" />
                            <div className="flex items-baseline gap-1">
                              <span className="text-[11px] font-extrabold text-orange-500">৳2,400</span>
                              <span className="text-[8px] line-through text-muted-foreground">৳2,500</span>
                            </div>
                            <div className="h-5 rounded border border-orange-500 text-orange-600 text-[8px] font-bold flex items-center justify-center">
                              Add To Cart
                            </div>
                          </div>
                        </div>
                      )}

                      {styleOption.id === 'style4' && (
                        <div className="space-y-2 flex-1 flex flex-col justify-between">
                          <div className="relative h-28 rounded-lg bg-gradient-to-b from-secondary/40 to-secondary/10 flex items-center justify-center overflow-hidden p-1.5">
                            <span className="absolute top-1.5 left-1.5 z-10 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-1.5 py-0.5 text-[7px] font-bold text-white">-31%</span>
                            {previewProductImage ? (
                              <img src={previewProductImage} alt="Preview" className="h-full w-full object-contain" />
                            ) : (
                              <div className="h-12 w-12 rounded-lg bg-violet-200 dark:bg-violet-800" />
                            )}
                          </div>
                          <div className="space-y-1">
                            <div className="text-[7px] font-bold uppercase text-primary">BRAND</div>
                            <div className="h-2.5 w-4/5 rounded bg-foreground/75" />
                            <div className="text-[11px] font-extrabold text-foreground leading-none">৳4,399</div>
                            <div className="grid grid-cols-2 gap-1 pt-0.5">
                              <span className="h-5 rounded border text-[7px] font-semibold flex items-center justify-center">Add Cart</span>
                              <span className="h-5 rounded bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-[7px] font-bold flex items-center justify-center">Buy Now</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] text-muted-foreground leading-snug">
                      {styleOption.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <Separator />

          {/* Sizing Mode Selector */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold">Card Size & Layout Mode</Label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setProductGridSettings((prev) => ({ ...prev, sizingMode: 'auto' }))}
                className={`text-left p-4 rounded-xl border transition-all ${
                  productGridSettings.sizingMode === 'auto'
                    ? 'border-purple-600 bg-purple-50/70 dark:bg-purple-950/30 ring-2 ring-purple-600/20'
                    : 'border-border hover:border-purple-300 bg-background'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm">Auto Size (Cards per Line)</span>
                  <Badge variant={productGridSettings.sizingMode === 'auto' ? 'default' : 'secondary'}>
                    {productGridSettings.sizingMode === 'auto' ? 'Active' : 'Select'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  Choose how many cards to show per line (e.g., 5 or 6). The system automatically adjusts card width and height to fit each screen.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setProductGridSettings((prev) => ({ ...prev, sizingMode: 'manual' }))}
                className={`text-left p-4 rounded-xl border transition-all ${
                  productGridSettings.sizingMode === 'manual'
                    ? 'border-purple-600 bg-purple-50/70 dark:bg-purple-950/30 ring-2 ring-purple-600/20'
                    : 'border-border hover:border-purple-300 bg-background'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm">Manual Size (Width &amp; Height)</span>
                  <Badge variant={productGridSettings.sizingMode === 'manual' ? 'default' : 'secondary'}>
                    {productGridSettings.sizingMode === 'manual' ? 'Active' : 'Select'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  Set exact card width and height in pixels. The system automatically decides how many cards fit per line based on the visitor&apos;s screen width.
                </p>
              </button>
            </div>
          </div>

          <Separator />

          {productGridSettings.sizingMode === 'auto' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <Label htmlFor="grid-cards-per-row">Cards per Line (Desktop)</Label>
                <div className="flex flex-wrap gap-2">
                  {[2, 3, 4, 5, 6, 7, 8].map((count) => (
                    <Button
                      key={count}
                      type="button"
                      size="sm"
                      variant={productGridSettings.cardsPerRow === count ? 'default' : 'outline'}
                      className={productGridSettings.cardsPerRow === count ? 'bg-purple-700 hover:bg-purple-800 text-white' : ''}
                      onClick={() => setProductGridSettings((prev) => ({ ...prev, cardsPerRow: count }))}
                    >
                      {count}
                    </Button>
                  ))}
                </div>
                <Input
                  id="grid-cards-per-row"
                  type="number"
                  min={2}
                  max={8}
                  value={productGridSettings.cardsPerRow || ''}
                  onChange={(e) =>
                    setProductGridSettings((prev) => ({
                      ...prev,
                      cardsPerRow: e.target.value === '' ? 0 : parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  onBlur={() =>
                    setProductGridSettings((prev) => ({
                      ...prev,
                      cardsPerRow: Math.max(2, Math.min(8, Number(prev.cardsPerRow) || 6)),
                    }))
                  }
                  className="max-w-[140px]"
                />
                <p className="text-xs text-muted-foreground">
                  Card width &amp; height scale automatically for {productGridSettings.cardsPerRow} cards per row on desktop screens.
                </p>
              </div>

              <div className="space-y-3">
                <Label htmlFor="grid-rows-auto">Number of Lines (Rows)</Label>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5, 6].map((r) => (
                    <Button
                      key={r}
                      type="button"
                      size="sm"
                      variant={productGridSettings.rows === r ? 'default' : 'outline'}
                      className={productGridSettings.rows === r ? 'bg-purple-700 hover:bg-purple-800 text-white' : ''}
                      onClick={() => setProductGridSettings((prev) => ({ ...prev, rows: r }))}
                    >
                      {r} {r === 1 ? 'Line' : 'Lines'}
                    </Button>
                  ))}
                </div>
                <Input
                  id="grid-rows-auto"
                  type="number"
                  min={1}
                  max={6}
                  value={productGridSettings.rows || ''}
                  onChange={(e) =>
                    setProductGridSettings((prev) => ({
                      ...prev,
                      rows: e.target.value === '' ? 0 : parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  onBlur={() =>
                    setProductGridSettings((prev) => ({
                      ...prev,
                      rows: Math.max(1, Math.min(6, Number(prev.rows) || 1)),
                    }))
                  }
                  className="max-w-[140px]"
                />
                <p className="text-xs text-muted-foreground">
                  Total products shown per section on desktop: <strong>{productGridSettings.cardsPerRow * productGridSettings.rows}</strong> cards.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div className="space-y-2">
                  <Label htmlFor="grid-card-width">Card Width (px)</Label>
                  <Input
                    id="grid-card-width"
                    type="number"
                    min={140}
                    max={440}
                    step={5}
                    value={productGridSettings.cardWidth || ''}
                    onChange={(e) =>
                      setProductGridSettings((prev) => ({
                        ...prev,
                        cardWidth: e.target.value === '' ? 0 : parseInt(e.target.value, 10) || 0,
                      }))
                    }
                    onBlur={() =>
                      setProductGridSettings((prev) => ({
                        ...prev,
                        cardWidth: Math.max(140, Math.min(440, Number(prev.cardWidth) || 220)),
                      }))
                    }
                  />
                  <p className="text-xs text-muted-foreground">Range: 140px – 440px (default 220px)</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="grid-card-height">Card Height (px)</Label>
                  <Input
                    id="grid-card-height"
                    type="number"
                    min={240}
                    max={600}
                    step={5}
                    value={productGridSettings.cardHeight || ''}
                    onChange={(e) =>
                      setProductGridSettings((prev) => ({
                        ...prev,
                        cardHeight: e.target.value === '' ? 0 : parseInt(e.target.value, 10) || 0,
                      }))
                    }
                    onBlur={() =>
                      setProductGridSettings((prev) => ({
                        ...prev,
                        cardHeight: Math.max(240, Math.min(600, Number(prev.cardHeight) || 340)),
                      }))
                    }
                  />
                  <p className="text-xs text-muted-foreground">Range: 240px – 600px (default 340px)</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="grid-rows-manual">Number of Lines (Rows)</Label>
                  <Input
                    id="grid-rows-manual"
                    type="number"
                    min={1}
                    max={6}
                    value={productGridSettings.rows || ''}
                    onChange={(e) =>
                      setProductGridSettings((prev) => ({
                        ...prev,
                        rows: e.target.value === '' ? 0 : parseInt(e.target.value, 10) || 0,
                      }))
                    }
                    onBlur={() =>
                      setProductGridSettings((prev) => ({
                        ...prev,
                        rows: Math.max(1, Math.min(6, Number(prev.rows) || 1)),
                      }))
                    }
                  />
                  <p className="text-xs text-muted-foreground">Lines displayed per section (1 – 6)</p>
                </div>
              </div>

              <div className="rounded-lg border bg-muted/30 p-3.5 text-xs text-muted-foreground flex flex-wrap items-center gap-x-6 gap-y-2">
                <span>
                  <strong className="text-foreground">1920px Wide Desktop:</strong>{' '}
                  {Math.max(1, Math.floor((1504 + 20) / (Math.max(140, productGridSettings.cardWidth || 220) + 20)))} cards/line ({Math.max(1, Math.floor((1504 + 20) / (Math.max(140, productGridSettings.cardWidth || 220) + 20))) * Math.max(1, productGridSettings.rows || 1)} total)
                </span>
                <span>
                  <strong className="text-foreground">1440px Laptop:</strong>{' '}
                  {Math.max(1, Math.floor((1248 + 16) / (Math.max(140, productGridSettings.cardWidth || 220) + 16)))} cards/line ({Math.max(1, Math.floor((1248 + 16) / (Math.max(140, productGridSettings.cardWidth || 220) + 16))) * Math.max(1, productGridSettings.rows || 1)} total)
                </span>
                <span>
                  <strong className="text-foreground">390px Mobile:</strong>{' '}
                  {Math.max(1, Math.floor((358 + 12) / (Math.max(140, productGridSettings.cardWidth || 220) + 12)))} cards/line ({Math.max(1, Math.floor((358 + 12) / (Math.max(140, productGridSettings.cardWidth || 220) + 12))) * Math.max(1, productGridSettings.rows || 1)} total)
                </span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t">
            <Button
              type="button"
              size="sm"
              onClick={() => void handleSaveProductGrid()}
              disabled={isSavingGrid}
            >
              {isSavingGrid ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" /> Save Grid Settings
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Homepage Animated Feature Cards Section */}
      <Card className="mt-8">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <CardTitle>Homepage Feature Cards</CardTitle>
              <CardDescription>
                Customize the 4 animated trust badge cards displayed at the bottom of the home page only.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetFeatures}
                disabled={isSavingFeatures}
              >
                <RotateCcw className="mr-2 h-4 w-4" /> Reset to Defaults
              </Button>
              <Button
                size="sm"
                onClick={handleSaveFeatures}
                disabled={isSavingFeatures}
              >
                {isSavingFeatures ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" /> Save Features
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {featuresBar.map((item, index) => {
              const previewUrl = featurePreviews[index] || item.image;
              return (
                <div
                  key={item.id || index}
                  className="p-4 border rounded-xl bg-card/60 flex flex-col gap-4 shadow-sm hover:shadow transition-shadow"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Card #{index + 1}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                      Home Only
                    </span>
                  </div>

                  {/* Icon / GIF Preview */}
                  <div className="flex flex-col items-center justify-center p-3 bg-muted/40 rounded-lg border border-dashed border-border min-h-[110px]">
                    {previewUrl ? (
                      <div className="relative w-16 h-16 flex items-center justify-center">
                        <Image
                          src={previewUrl}
                          alt={item.title || `Feature ${index + 1}`}
                          width={56}
                          height={56}
                          unoptimized
                          className="max-h-14 max-w-14 object-contain"
                        />
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">No icon selected</div>
                    )}
                    <Label
                      htmlFor={`feature-file-${index}`}
                      className="mt-2 text-xs text-primary cursor-pointer hover:underline font-medium"
                    >
                      Change GIF / Icon
                    </Label>
                    <Input
                      id={`feature-file-${index}`}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFeatureFileChange(index, e.target.files?.[0] || null)}
                    />
                  </div>

                  {/* Title & Subtitle inputs */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor={`feature-title-${index}`} className="text-xs font-semibold">
                        Title
                      </Label>
                      <Input
                        id={`feature-title-${index}`}
                        value={item.title}
                        placeholder="e.g. 24/7 Support"
                        className="h-9 text-sm"
                        onChange={(e) => handleFeatureTextChange(index, 'title', e.target.value)}
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor={`feature-text-${index}`} className="text-xs font-semibold">
                        Subtitle
                      </Label>
                      <Input
                        id={`feature-text-${index}`}
                        value={item.text}
                        placeholder="e.g. Always here to help"
                        className="h-9 text-sm"
                        onChange={(e) => handleFeatureTextChange(index, 'text', e.target.value)}
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor={`feature-image-url-${index}`} className="text-[11px] text-muted-foreground">
                        Image / GIF Path
                      </Label>
                      <Input
                        id={`feature-image-url-${index}`}
                        value={item.image}
                        placeholder="/images/features/..."
                        className="h-8 text-xs font-mono text-muted-foreground"
                        onChange={(e) => handleFeatureTextChange(index, 'image', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Homepage About & SEO Content (HTML Supported) */}
      <Card className="mt-8 shadow-sm border-border/80">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileCode className="h-5 w-5 text-primary" />
              <CardTitle className="text-xl">Homepage About & SEO Text (HTML Supported)</CardTitle>
              <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
                Home Only (Before Footer)
              </Badge>
            </div>
            <CardDescription>
              Custom HTML content section displayed at the bottom of the home page only, right before the footer.
              Supports raw HTML tags like &lt;h1&gt;, &lt;h2&gt;, &lt;p&gt;, &lt;strong&gt;, &lt;a&gt;, &lt;ul&gt;, and &lt;li&gt;.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPreviewAbout(!previewAbout)}
              className="text-xs"
            >
              {previewAbout ? <EyeOff className="mr-1.5 h-3.5 w-3.5" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
              {previewAbout ? "Edit HTML Code" : "Preview Rendered HTML"}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetAbout}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset to Default
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={isSavingAbout}
              onClick={handleSaveAbout}
              className="text-xs bg-primary hover:bg-primary/90 font-semibold"
            >
              {isSavingAbout ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                  Save HTML Section
                </>
              )}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Enable Toggle & Quick Tag Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border bg-muted/40">
            <div className="flex items-center gap-2.5">
              <Switch
                id="about-enabled-switch"
                checked={aboutEnabled}
                onCheckedChange={setAboutEnabled}
              />
              <Label htmlFor="about-enabled-switch" className="text-sm font-semibold cursor-pointer">
                Show this section on Home Page
              </Label>
              <span className="text-xs text-muted-foreground">
                ({aboutEnabled ? 'Visible' : 'Hidden'})
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-medium text-muted-foreground mr-1">Insert Tags:</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-6 text-[11px] px-2"
                onClick={() => setAboutContent(prev => prev + '\n<h2>New Subheading</h2>\n')}
              >
                + &lt;h2&gt;
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-6 text-[11px] px-2"
                onClick={() => setAboutContent(prev => prev + '\n<p>New paragraph text...</p>\n')}
              >
                + &lt;p&gt;
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-6 text-[11px] px-2"
                onClick={() => setAboutContent(prev => prev + ' <strong>Bold text</strong> ')}
              >
                + &lt;strong&gt;
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-6 text-[11px] px-2"
                onClick={() => setAboutContent(prev => prev + ' <a href="/products">Link text</a> ')}
              >
                + &lt;a&gt;
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-6 text-[11px] px-2"
                onClick={() => setAboutContent(prev => prev + '\n<ul>\n  <li>List item 1</li>\n  <li>List item 2</li>\n</ul>\n')}
              >
                + &lt;ul&gt;
              </Button>
            </div>
          </div>

          {/* Edit Mode vs Preview Mode */}
          {previewAbout ? (
            <div className="w-full rounded-2xl border border-border/80 bg-card p-6 sm:p-8 shadow-md hover:shadow-lg transition-shadow space-y-4">
              <div className="flex items-center justify-between border-b pb-2 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Rendered HTML Preview (As it will appear on Home Page)
                </span>
                <Badge variant="outline" className="text-xs">Live Preview</Badge>
              </div>

              <div
                className="w-full max-w-none space-y-4 text-sm md:text-base leading-relaxed text-black dark:text-neutral-100
                  [&_.online-store-about]:w-full [&_.online-store-about]:max-w-none [&_.online-store-about]:space-y-4
                  [&_h1]:text-xl [&_h1]:md:text-2xl [&_h1]:font-bold [&_h1]:font-headline [&_h1]:text-black dark:[&_h1]:text-white [&_h1]:pb-2.5 [&_h1]:border-b [&_h1]:border-border [&_h1]:mb-4
                  [&_h2]:text-lg [&_h2]:md:text-xl [&_h2]:font-bold [&_h2]:font-headline [&_h2]:text-black dark:[&_h2]:text-white [&_h2]:mt-8 [&_h2]:pb-2 [&_h2]:border-b [&_h2]:border-border/80 [&_h2]:mb-3.5
                  [&_h3]:text-base [&_h3]:md:text-lg [&_h3]:font-bold [&_h3]:font-headline [&_h3]:text-black dark:[&_h3]:text-white [&_h3]:mt-6 [&_h3]:pb-1.5 [&_h3]:border-b [&_h3]:border-border/70 [&_h3]:mb-2.5
                  [&_p]:text-black dark:[&_p]:text-neutral-100 [&_p]:mb-3.5 [&_p]:leading-relaxed
                  [&_strong]:font-semibold [&_strong]:text-black dark:[&_strong]:text-white
                  [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline [&_a]:font-medium
                  [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_ul]:my-4
                  [&_li]:leading-relaxed [&_li]:text-black dark:[&_li]:text-neutral-100"
                dangerouslySetInnerHTML={{ __html: sanitizeClientHtml(aboutContent) }}
              />
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="about-html-content" className="text-xs font-semibold text-muted-foreground">
                  HTML Content Code
                </Label>
                <span className="text-xs text-muted-foreground font-mono">
                  {aboutContent.length} characters
                </span>
              </div>
              <Textarea
                id="about-html-content"
                value={aboutContent}
                rows={16}
                onChange={(e) => setAboutContent(e.target.value)}
                placeholder="<section class='online-store-about'>\n  <h1>Title</h1>\n  <p>Content...</p>\n</section>"
                className="font-mono text-xs md:text-sm leading-relaxed p-4 bg-muted/20"
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Section</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4 max-h-[70vh] overflow-y-auto pr-2">
            <div className="space-y-2">
              <Label htmlFor="section-name">Section Name</Label>
              <Input
                id="section-name"
                value={editedName}
                onChange={(e) => setEditedName(e.target.value)}
                className="mt-2"
              />
            </div>
            {sectionToEdit?.type === 'product-grid' && (
              <div className="space-y-2">
                <Label>Product Category</Label>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {productCategories.map(cat => (
                      <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {sectionToEdit?.type === 'single-banner-large' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="banner-link">Banner Link</Label>
                  <Input
                    id="banner-link"
                    value={editedLink}
                    onChange={(e) => setEditedLink(e.target.value)}
                    placeholder="e.g., /products/some-product"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="banner-image">New Banner Image (Optional)</Label>
                  <Input
                    id="banner-image"
                    type="file"
                    accept="image/*"
                    onChange={(e) => setNewImageFile(e.target.files?.[0] || null)}
                  />
                </div>
                {sectionToEdit.content.image && (
                  <div>
                    <Label>Current Image</Label>
                    <Image
                      src={sectionToEdit.content.image}
                      alt="Current banner image"
                      width={120}
                      height={15}
                      className="mt-2 rounded-md border object-cover"
                    />
                  </div>
                )}
              </div>
            )}
            {sectionToEdit?.type === 'promo-banner-pair' && (
              <div className="space-y-6">
                {(sectionToEdit.content as PromoBanner[]).map((banner, index) => (
                  <div key={banner.id || index} className="space-y-4 p-4 border rounded-md">
                    <h4 className="font-semibold">Banner {index + 1}</h4>
                    <div className="space-y-2">
                      <Label htmlFor={`promo-link-${index}`}>Banner Link</Label>
                      <Input
                        id={`promo-link-${index}`}
                        value={promoBannerData[index]?.link || ''}
                        onChange={(e) => {
                          const newPromoData = [...promoBannerData];
                          newPromoData[index].link = e.target.value;
                          setPromoBannerData(newPromoData);
                        }}
                        placeholder="e.g., /products/category"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`promo-image-${index}`}>New Image (Optional)</Label>
                      <Input
                        id={`promo-image-${index}`}
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePromoBannerFileChange(index, e.target.files?.[0] || null)}
                      />
                    </div>
                    <div>
                      <Label>Current Image</Label>
                      <Image
                        src={banner.image}
                        alt={`Current banner ${index + 1}`}
                        width={200}
                        height={100}
                        className="mt-2 rounded-md border object-cover"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setIsFormOpen(false)}>Cancel</Button>
            <Button onClick={handleUpdateSection} disabled={isSaving}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!sectionToDelete} onOpenChange={(open) => !open && setSectionToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently remove the "{sectionToDelete?.name}" section from your homepage.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteSection} className="bg-destructive hover:bg-destructive/90">Delete Section</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
