
"use client";

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { optionalFileListOrString } from '@/lib/zod-file';
import NextImage from 'next/image';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, PlusCircle, Edit, Trash2, GripVertical, Save, LayoutTemplate } from "lucide-react";
import { doc, getDoc, setDoc } from '@/lib/db';
import { uploadFile, getFileUrl } from "@/lib/r2";
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { defaultHeroBanners, type HeroBanner, type HomepageHeroVersion } from '@/lib/placeholder-data';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { DndContext, closestCenter, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const heroSchema = z.object({
  id: z.coerce.number().optional(),
  headline: z.string().optional(),
  subheadline: z.string().optional(),
  buttonText: z.string().optional(),
  link: z.string().optional(),
  image: optionalFileListOrString,
});

type HeroFormData = z.infer<typeof heroSchema>;



function SortableBannerItem({ banner, onEdit, onDelete }: { banner: HeroBanner; onEdit: (banner: HeroBanner) => void; onDelete: (banner: HeroBanner) => void; }) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
    } = useSortable({id: banner.id});

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
    };
    
    return (
        <AccordionItem ref={setNodeRef} style={style} value={String(banner.id)} className="bg-background border rounded-md mb-2 overflow-hidden">
            <AccordionTrigger className="font-semibold hover:no-underline p-4">
                <div className="flex items-center gap-4">
                    <div {...attributes} {...listeners} className="cursor-grab p-2">
                        <GripVertical className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <NextImage src={banner.image} alt={banner.headline || 'Hero Banner'} width={60} height={34} className="rounded-md object-cover h-9 w-16" />
                    <span>{banner.headline || "Untitled Banner"}</span>
                </div>
            </AccordionTrigger>
            <AccordionContent>
                <div className="flex items-start justify-between p-4 bg-secondary/50 border-t">
                    <div className="space-y-4">
                         {banner.subheadline && (
                             <div>
                                <p className="text-sm font-semibold">Subheadline:</p>
                                <p className="text-sm text-muted-foreground">{banner.subheadline}</p>
                             </div>
                         )}
                         {banner.buttonText && (
                             <div>
                                <p className="text-sm font-semibold">Button:</p>
                                <p className="text-sm text-muted-foreground">{banner.buttonText} (links to {banner.link || '#'})</p>
                             </div>
                         )}
                    </div>
                    <div className="flex flex-col gap-2 shrink-0 ml-4">
                        <Button size="sm" variant="outline" onClick={() => onEdit(banner)}>
                            <Edit className="mr-2 h-4 w-4" /> Edit
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => onDelete(banner)}>
                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                        </Button>
                    </div>
                </div>
            </AccordionContent>
        </AccordionItem>
    );
}

export default function HomepageHeroSettingsPage() {
    const router = useRouter();
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSavingVersion, setIsSavingVersion] = useState(false);

    const [heroVersion, setHeroVersion] = useState<HomepageHeroVersion>('v1');
    const [savedHeroVersion, setSavedHeroVersion] = useState<HomepageHeroVersion>('v1');
    const [banners, setBanners] = useState<HeroBanner[]>([]);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingBanner, setEditingBanner] = useState<HeroBanner | null>(null);
    const [bannerToDelete, setBannerToDelete] = useState<HeroBanner | null>(null);

    const form = useForm<HeroFormData>({
        resolver: zodResolver(heroSchema)
    });

    useEffect(() => {
      const fetchHeroData = async () => {
          setIsLoading(true);
          try {
              const docRef = doc({} as any, 'public_content', 'homepage');
              const docSnap = await getDoc(docRef);
              if (docSnap.exists()) {
                  const data = docSnap.data();
                  setBanners(data?.heroBanners || defaultHeroBanners);
                  const loadedVersion: HomepageHeroVersion = data?.heroVersion === 'v2' ? 'v2' : 'v1';
                  setHeroVersion(loadedVersion);
                  setSavedHeroVersion(loadedVersion);
              } else {
                   setBanners(defaultHeroBanners);
                   setHeroVersion('v1');
                   setSavedHeroVersion('v1');
              }
          } catch (error) {
              console.error("Failed to fetch hero data:", error);
              toast({ variant: 'destructive', title: 'Error', description: 'Could not load hero data.' });
          } finally {
              setIsLoading(false);
          }
      };
      fetchHeroData();
    }, [toast]);

    const handleOpenForm = (banner?: HeroBanner) => {
        if (banner) {
            setEditingBanner(banner);
            form.reset({ ...banner, image: banner.image });
        } else {
            setEditingBanner(null);
            form.reset({ id: Date.now(), headline: '', subheadline: '', buttonText: '', link: '', image: undefined });
        }
        setIsFormOpen(true);
    };
    
    const handleSaveChanges = async (allBanners: HeroBanner[]) => {
        setIsSubmitting(true);
        try {
            const docRef = doc({} as any, 'public_content', 'homepage');
            await setDoc(docRef, { heroBanners: allBanners }, { merge: true });
            setBanners(allBanners);
            router.refresh();
            toast({ title: 'Success', description: 'Homepage hero banners updated successfully.' });
        } catch (error) {
            console.error("Error updating document:", error);
            toast({ variant: 'destructive', title: 'Save Failed', description: 'Could not update hero settings.' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleSaveHeroVersion = async () => {
        setIsSavingVersion(true);
        try {
            const docRef = doc({} as any, 'public_content', 'homepage');
            await setDoc(docRef, { heroVersion }, { merge: true });
            setSavedHeroVersion(heroVersion);
            router.refresh();
            toast({
                title: 'Hero Version Saved',
                description: `Frontend now displays Hero ${heroVersion === 'v1' ? 'Version 1 (Sidebar Categories + Hero)' : 'Version 2 (Full-Width Hero + Primary Menu)'}.`,
            });
        } catch (error: any) {
            console.error("Error saving hero version:", error);
            toast({
                variant: 'destructive',
                title: 'Save Failed',
                description: error?.message || 'Could not update hero layout version.',
            });
        } finally {
            setIsSavingVersion(false);
        }
    };
    
    const onFormSubmit: SubmitHandler<HeroFormData> = async (data) => {
        setIsSubmitting(true);
        let imageUrl = editingBanner?.image || '';
        
        try {
            if (data.image instanceof FileList && data.image.length > 0) {
                const file = data.image[0];
                const path = `homepage/hero/${Date.now()}-${file.name}`;
                await uploadFile(path, file, file.type);
                imageUrl = await getFileUrl(path);
            } else if (!imageUrl && !editingBanner) {
                 toast({ variant: 'destructive', title: 'Error', description: 'An image is required for a new hero banner.' });
                 setIsSubmitting(false);
                 return;
            }
            
            const newBannerData: HeroBanner = {
                id: editingBanner?.id || data.id || Date.now(),
                headline: data.headline,
                subheadline: data.subheadline,
                buttonText: data.buttonText,
                link: data.link,
                image: imageUrl,
            };

            let updatedBanners;
            if (editingBanner) {
                updatedBanners = banners.map(c => c.id === editingBanner.id ? newBannerData : c);
            } else {
                updatedBanners = [...banners, newBannerData];
            }
            
            await handleSaveChanges(updatedBanners);
            setIsFormOpen(false);
        } catch (error: any) {
            console.error("Error saving banner:", error);
            toast({ variant: 'destructive', title: 'Error', description: error.message || 'Could not save the banner.' });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleDelete = async () => {
        if (!bannerToDelete) return;
        const updatedBanners = banners.filter(c => c.id !== bannerToDelete.id);
        await handleSaveChanges(updatedBanners);
        setBannerToDelete(null);
    };

    const handleDragEnd = (event: DragEndEvent) => {
        const {active, over} = event;
        if (over && active.id !== over.id) {
            const oldIndex = banners.findIndex((b) => b.id === active.id);
            const newIndex = banners.findIndex((b) => b.id === over.id);
            const newOrder = arrayMove(banners, oldIndex, newIndex);
            setBanners(newOrder); 
            handleSaveChanges(newOrder); 
        }
    };

    const isVersionDirty = heroVersion !== savedHeroVersion;

    return (
        <div className="space-y-6">
            {/* Hero Section Layout Version Selector */}
            <Card>
                <CardHeader>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 shrink-0 mt-0.5">
                                <LayoutTemplate className="h-5 w-5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <CardTitle>Hero Layout Version</CardTitle>
                                    {isVersionDirty ? (
                                        <Badge variant="outline" className="border-amber-500/60 text-amber-600 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/30">
                                            Unsaved Changes
                                        </Badge>
                                    ) : (
                                        <Badge variant="outline" className="border-emerald-500/50 text-emerald-600 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30">
                                            Active: {savedHeroVersion === 'v1' ? 'Version 1' : 'Version 2'}
                                        </Badge>
                                    )}
                                </div>
                                <CardDescription className="mt-1">
                                    Choose which Hero section layout displays on the homepage storefront. Header, body sections, and footer remain unchanged.
                                </CardDescription>
                            </div>
                        </div>
                        <Button
                            type="button"
                            onClick={handleSaveHeroVersion}
                            disabled={isSavingVersion || isLoading}
                            className="shrink-0"
                        >
                            {isSavingVersion ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                                </>
                            ) : (
                                <>
                                    <Save className="mr-2 h-4 w-4" /> Save Hero Version
                                </>
                            )}
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Skeleton className="h-44 w-full rounded-xl" />
                            <Skeleton className="h-44 w-full rounded-xl" />
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Version 1 Card */}
                            <button
                                type="button"
                                onClick={() => setHeroVersion('v1')}
                                className={`text-left p-4 rounded-xl border transition-all space-y-3 ${
                                    heroVersion === 'v1'
                                        ? 'border-purple-600 bg-purple-50/60 dark:bg-purple-950/30 ring-2 ring-purple-600/20'
                                        : 'border-border hover:border-purple-300 bg-background'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-sm">Version 1 — Sidebar Categories + Hero</span>
                                    <Badge variant={heroVersion === 'v1' ? 'default' : 'secondary'}>
                                        {heroVersion === 'v1' ? 'Selected' : 'Select'}
                                    </Badge>
                                </div>

                                {/* Visual Wireframe Preview V1 */}
                                <div className="rounded-lg border bg-background p-2.5 grid grid-cols-4 gap-2 h-24">
                                    <div className="col-span-1 rounded border border-purple-500/40 bg-purple-100/50 dark:bg-purple-950/40 flex flex-col p-1.5 gap-1">
                                        <div className="h-2.5 w-full rounded bg-purple-600/80" />
                                        <div className="h-1.5 w-4/5 rounded bg-muted-foreground/25" />
                                        <div className="h-1.5 w-3/4 rounded bg-muted-foreground/25" />
                                        <div className="h-1.5 w-4/5 rounded bg-muted-foreground/25" />
                                    </div>
                                    <div className="col-span-3 flex flex-col gap-1.5">
                                        <div className="flex gap-1">
                                            <div className="h-2.5 w-10 rounded bg-blue-500/30 border border-blue-500/40" />
                                            <div className="h-2.5 w-10 rounded bg-blue-500/30 border border-blue-500/40" />
                                            <div className="h-2.5 w-10 rounded bg-blue-500/30 border border-blue-500/40" />
                                        </div>
                                        <div className="flex-1 rounded border bg-gradient-to-r from-purple-500/15 to-blue-500/15 flex items-center justify-center text-[10px] font-medium text-muted-foreground">
                                            Hero Carousel (75% Width)
                                        </div>
                                    </div>
                                </div>

                                <p className="text-xs text-muted-foreground">
                                    Left column displays the All Categories list; right column displays the Top Primary Menu above Hero banner images.
                                </p>
                            </button>

                            {/* Version 2 Card */}
                            <button
                                type="button"
                                onClick={() => setHeroVersion('v2')}
                                className={`text-left p-4 rounded-xl border transition-all space-y-3 ${
                                    heroVersion === 'v2'
                                        ? 'border-purple-600 bg-purple-50/60 dark:bg-purple-950/30 ring-2 ring-purple-600/20'
                                        : 'border-border hover:border-purple-300 bg-background'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-sm">Version 2 — Full-Width Hero + Primary Menu</span>
                                    <Badge variant={heroVersion === 'v2' ? 'default' : 'secondary'}>
                                        {heroVersion === 'v2' ? 'Selected' : 'Select'}
                                    </Badge>
                                </div>

                                {/* Visual Wireframe Preview V2 */}
                                <div className="rounded-lg border bg-background p-2.5 flex flex-col gap-1.5 h-24">
                                    <div className="flex items-center gap-1.5">
                                        <div className="h-3 px-1.5 rounded bg-blue-600 text-[8px] text-white font-semibold flex items-center shrink-0">
                                            All Categories
                                        </div>
                                        <div className="h-2.5 w-10 rounded bg-blue-500/30 border border-blue-500/40" />
                                        <div className="h-2.5 w-10 rounded bg-blue-500/30 border border-blue-500/40" />
                                        <div className="h-2.5 w-10 rounded bg-blue-500/30 border border-blue-500/40" />
                                    </div>
                                    <div className="flex-1 rounded border bg-gradient-to-r from-purple-500/20 to-indigo-500/20 flex items-center justify-center text-[10px] font-medium text-muted-foreground">
                                        Hero Carousel (100% Full Website Container Width)
                                    </div>
                                </div>

                                <p className="text-xs text-muted-foreground">
                                    Shows a blue All Categories dropdown button beside the Top Primary Menu, with Hero banners spanning the full website container width.
                                </p>
                            </button>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle>Homepage Hero Section</CardTitle>
                            <CardDescription>Manage the banners in your homepage hero carousel.</CardDescription>
                        </div>
                        <Button onClick={() => handleOpenForm()}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Add Hero Banner
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="space-y-2">
                           {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
                        </div>
                    ) : banners.length > 0 ? (
                        <DndContext sensors={[]} onDragEnd={handleDragEnd} collisionDetection={closestCenter}>
                            <SortableContext items={banners} strategy={verticalListSortingStrategy}>
                                <Accordion type="single" collapsible className="w-full space-y-2">
                                   {banners.map((banner) => (
                                       <SortableBannerItem key={banner.id} banner={banner} onEdit={handleOpenForm} onDelete={setBannerToDelete} />
                                   ))}
                                </Accordion>
                            </SortableContext>
                        </DndContext>
                    ) : (
                        <p className="text-muted-foreground text-center py-4">No hero banners created yet.</p>
                    )}
                </CardContent>
            </Card>

            <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editingBanner ? "Edit Hero Banner" : "Add New Hero Banner"}</DialogTitle>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onFormSubmit)}>
                            <div className="space-y-4 py-4">
                               <FormField control={form.control} name="headline" render={({ field }) => (
                                    <FormItem>
                                    <FormLabel>Headline (Optional)</FormLabel>
                                    <FormControl><Input placeholder="e.g. GADGET FEST" {...field} /></FormControl>
                                    <FormMessage />
                                    </FormItem>
                                )}/>
                               <FormField control={form.control} name="subheadline" render={({ field }) => (
                                    <FormItem>
                                    <FormLabel>Subheadline (Optional)</FormLabel>
                                    <FormControl><Input placeholder="e.g. Up to 60% off..." {...field} /></FormControl>
                                    <FormMessage />
                                    </FormItem>
                                )}/>
                               <FormField control={form.control} name="buttonText" render={({ field }) => (
                                    <FormItem>
                                    <FormLabel>Button Text (Optional)</FormLabel>
                                    <FormControl><Input placeholder="e.g. Shop Now" {...field} /></FormControl>
                                    <FormMessage />
                                    </FormItem>
                                )}/>
                               <FormField control={form.control} name="link" render={({ field }) => (
                                    <FormItem>
                                    <FormLabel>Button Link (Optional)</FormLabel>
                                    <FormControl><Input placeholder="e.g. /products" {...field} /></FormControl>
                                    <FormMessage />
                                    </FormItem>
                                )}/>
                               <FormField control={form.control} name="image" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Background Image</FormLabel>
                                        <FormControl><Input type="file" accept="image/*" onChange={(e) => field.onChange(e.target.files)} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}/>
                                {editingBanner?.image && !form.watch('image')?.[0] && (
                                    <div className="text-sm text-muted-foreground mt-2">
                                        <Label>Current image:</Label>
                                        <NextImage src={editingBanner.image} alt="current" width={80} height={45} className="mt-1 h-16 w-32 object-cover rounded-md border" />
                                    </div>
                                )}
                            </div>
                            <DialogFooter>
                                <Button type="button" variant="ghost" onClick={() => setIsFormOpen(false)} disabled={isSubmitting}>Cancel</Button>
                                <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Save Changes
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <AlertDialog open={!!bannerToDelete} onOpenChange={(open) => !open && setBannerToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>This will permanently delete the hero banner "{bannerToDelete?.headline || 'this banner'}". This action cannot be undone.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setBannerToDelete(null)}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
