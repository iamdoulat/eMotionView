

"use client";

import { useState, useEffect } from 'react';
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
import { GripVertical, Loader2, PlusCircle, Edit, Trash2, RotateCcw, Save, Eye, EyeOff, FileCode } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { collection, doc, getDoc, getDocs, setDoc } from '@/lib/db';
import { uploadFile, getFileUrl } from '@/lib/r2';
import { defaultHomepageSections, type Section, predefinedProductGrids, type Category, type PromoBanner, type SingleBanner, defaultFeaturesBar, type FeatureItem, defaultHomepageAboutHtml } from '@/lib/placeholder-data';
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

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const sectionsDocRef = doc({} as any, 'public_content', 'homepage');
        const categoriesCollectionRef = collection('categories');

        const [sectionsSnap, categoriesSnap] = await Promise.all([
            getDoc(sectionsDocRef),
            getDocs(categoriesCollectionRef)
        ]);
        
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
        setProductCategories(categoryList);

      } catch (error) {
        console.error("Failed to fetch homepage data:", error);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not load homepage layout or categories. Check Firestore rules.' });
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [toast]);
  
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
        await setDoc(docRef, { sections: newSections }, { merge: true });
        setSections(newSections); // Update local state after successful save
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
    let newSection = {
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

        let updatedSectionData: Partial<Section> = { name: editedName.trim() };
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
                {isSaving && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin"/> Saving...</div>}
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
            <div className="p-6 rounded-xl border bg-card space-y-4">
              <div className="flex items-center justify-between border-b pb-2 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Rendered HTML Preview (As it will appear on Home Page)
                </span>
                <Badge variant="outline" className="text-xs">Live Preview</Badge>
              </div>

              <div
                className="w-full max-w-none space-y-4 text-sm md:text-base leading-relaxed text-muted-foreground
                  [&_.online-store-about]:w-full [&_.online-store-about]:max-w-none [&_.online-store-about]:space-y-4
                  [&_h1]:text-xl [&_h1]:md:text-2xl [&_h1]:font-bold [&_h1]:font-headline [&_h1]:text-foreground [&_h1]:pb-2.5 [&_h1]:border-b [&_h1]:border-border [&_h1]:mb-4
                  [&_h2]:text-lg [&_h2]:md:text-xl [&_h2]:font-bold [&_h2]:font-headline [&_h2]:text-foreground [&_h2]:mt-8 [&_h2]:pb-2 [&_h2]:border-b [&_h2]:border-border/80 [&_h2]:mb-3.5
                  [&_h3]:text-base [&_h3]:md:text-lg [&_h3]:font-bold [&_h3]:font-headline [&_h3]:text-foreground [&_h3]:mt-6 [&_h3]:pb-1.5 [&_h3]:border-b [&_h3]:border-border/70 [&_h3]:mb-2.5
                  [&_p]:mb-3.5 [&_p]:leading-relaxed
                  [&_strong]:font-semibold [&_strong]:text-foreground
                  [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline [&_a]:font-medium
                  [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_ul]:my-4
                  [&_li]:leading-relaxed [&_li]:text-muted-foreground"
                dangerouslySetInnerHTML={{ __html: aboutContent }}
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
