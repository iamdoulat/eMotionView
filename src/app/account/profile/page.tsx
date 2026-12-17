"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { auth } from "@/lib/firebase";
import { db, doc, getDoc, setDoc } from "@/lib/db";
import {
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  type User,
} from "firebase/auth";
import {
  BD_DIVISIONS,
  findDivisionByDistrict,
  getDistrictsForDivision,
  getUpazilasForDistrict,
} from "@/lib/bd-locations";
import { cn } from "@/lib/utils";
import {
  Building2,
  Home,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";

export default function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");

  // Default Shipping Address
  const [street, setStreet] = useState("");
  const [upazila, setUpazila] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("Dhaka");
  const [zipCode, setZipCode] = useState("");
  const [country, setCountry] = useState("Bangladesh");
  const [addressType, setAddressType] = useState<"home" | "office">("home");
  const [shipFirstName, setShipFirstName] = useState("");
  const [shipLastName, setShipLastName] = useState("");
  const [shipMobile, setShipMobile] = useState("");

  const [userCollection, setUserCollection] = useState<"customers" | "staffs" | "users">("customers");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const { toast } = useToast();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        try {
          const customerDocRef = doc(db, "customers", currentUser.uid);
          let userDocSnap = await getDoc(customerDocRef);
          let collectionName: "customers" | "staffs" | "users" = "customers";

          if (!userDocSnap.exists()) {
            const staffDocRef = doc(db, "staffs", currentUser.uid);
            const staffSnap = await getDoc(staffDocRef);
            if (staffSnap.exists()) {
              userDocSnap = staffSnap;
              collectionName = "staffs";
            } else {
              const userDocRef = doc(db, "users", currentUser.uid);
              const legacySnap = await getDoc(userDocRef);
              if (legacySnap.exists()) {
                userDocSnap = legacySnap;
                collectionName = "users";
              }
            }
          }

          setUserCollection(collectionName);

          if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            const fullName = String(userData.name || currentUser.displayName || "").trim();
            const firstSpace = fullName.indexOf(" ");
            const derivedFirst = firstSpace > 0 ? fullName.slice(0, firstSpace) : fullName;
            const derivedLast = firstSpace > 0 ? fullName.slice(firstSpace + 1) : "";

            setFirstName(derivedFirst);
            setLastName(derivedLast);
            setEmail(String(userData.email || currentUser.email || ""));
            setMobile(String(userData.mobileNumber || ""));

            const addr = userData.shippingAddress || {};
            const resolvedCountry = String(addr.country || "Bangladesh").trim() || "Bangladesh";
            const savedCity = String(addr.city || "").trim();
            const inferredDivision = savedCity ? findDivisionByDistrict(savedCity) : undefined;
            const resolvedState =
              resolvedCountry.toLowerCase() === "bangladesh"
                ? inferredDivision || String(addr.state || "Dhaka").trim() || "Dhaka"
                : String(addr.state || "").trim();
            const canonicalDistrict =
              getDistrictsForDivision(resolvedState).find(
                (d) => d.toLowerCase() === savedCity.toLowerCase()
              ) || savedCity;
            const savedUpazila = String(addr.upazila || "").trim();
            const canonicalUpazila =
              getUpazilasForDistrict(canonicalDistrict).find(
                (u) => u.toLowerCase() === savedUpazila.toLowerCase()
              ) || savedUpazila;

            setStreet(String(addr.street || ""));
            setCity(canonicalDistrict);
            setState(resolvedState);
            setUpazila(canonicalUpazila);
            setZipCode(String(addr.zipCode || ""));
            setCountry(resolvedCountry);
            setAddressType(addr.addressType === "office" ? "office" : "home");

            setShipFirstName(String(addr.firstName || derivedFirst));
            setShipLastName(String(addr.lastName || derivedLast));
            setShipMobile(String(addr.mobileNumber || addr.phone || userData.mobileNumber || ""));
          } else {
            // New customer document will be created on first save
            const authName = String(currentUser.displayName || "").trim();
            const firstSpace = authName.indexOf(" ");
            const fName = firstSpace > 0 ? authName.slice(0, firstSpace) : authName;
            const lName = firstSpace > 0 ? authName.slice(firstSpace + 1) : "";

            setFirstName(fName);
            setLastName(lName);
            setEmail(currentUser.email || "");
            setShipFirstName(fName);
            setShipLastName(lName);
            setCountry("Bangladesh");
            setState("Dhaka");
            setAddressType("home");
          }
        } catch (error) {
          console.error("Failed to load profile:", error);
          setEmail(currentUser.email || "");
        }
      } else {
        setUser(null);
      }
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const isBangladesh = country.trim().toLowerCase() === "bangladesh" || country.trim().toUpperCase() === "BD";

  const districtOptions = useMemo(() => {
    const list = getDistrictsForDivision(state);
    if (city && !list.some((d) => d.toLowerCase() === city.toLowerCase())) {
      return [city, ...list];
    }
    return list;
  }, [state, city]);

  const upazilaOptions = useMemo(() => {
    const matchedDistrict =
      districtOptions.find((d) => d.toLowerCase() === city.toLowerCase()) || city;
    const list = getUpazilasForDistrict(matchedDistrict);
    if (upazila && !list.some((u) => u.toLowerCase() === upazila.toLowerCase())) {
      return [upazila, ...list];
    }
    return list;
  }, [districtOptions, city, upazila]);

  const hasPasswordProvider = useMemo(
    () => Boolean(user?.providerData?.some((p) => p.providerId === "password")),
    [user]
  );

  const handleSave = async () => {
    if (!user) {
      toast({
        variant: "destructive",
        title: "Not signed in",
        description: "Please sign in to save your profile.",
      });
      return;
    }

    if (!firstName.trim()) {
      toast({ variant: "destructive", title: "Validation Error", description: "First Name is required." });
      return;
    }
    if (!email.trim()) {
      toast({ variant: "destructive", title: "Validation Error", description: "Email is required." });
      return;
    }
    if (!mobile.trim()) {
      toast({ variant: "destructive", title: "Validation Error", description: "Mobile Number is required." });
      return;
    }

    const resolvedShipFirst = shipFirstName.trim() || firstName.trim();
    const resolvedShipLast = shipLastName.trim() || lastName.trim();
    const resolvedShipMobile = shipMobile.trim() || mobile.trim();
    const resolvedFullName = `${resolvedShipFirst} ${resolvedShipLast}`.trim();

    setIsSaving(true);
    try {
      const userDocRef = doc(db, userCollection, user.uid);
      await setDoc(
        userDocRef,
        {
          name: `${firstName.trim()} ${lastName.trim()}`.trim(),
          email: email.trim(),
          mobileNumber: mobile.trim(),
          shippingAddress: {
            fullName: resolvedFullName,
            firstName: resolvedShipFirst,
            lastName: resolvedShipLast,
            mobileNumber: resolvedShipMobile,
            street: street.trim(),
            upazila: upazila.trim(),
            city: city.trim(),
            state: state.trim(),
            zipCode: zipCode.trim(),
            country: country.trim() || "Bangladesh",
            addressType,
          },
        },
        { merge: true }
      );
      toast({ title: "Profile Saved", description: "Your profile and shipping address have been updated." });
    } catch (error) {
      console.error("Profile update error: ", error);
      toast({ variant: "destructive", title: "Error", description: "Could not update your profile." });
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (!user || !user.email) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "You must be signed in with an email account.",
      });
      return;
    }
    if (!currentPassword) {
      toast({
        variant: "destructive",
        title: "Validation Error",
        description: "Please enter your current password.",
      });
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      toast({
        variant: "destructive",
        title: "Weak Password",
        description: "New password must be at least 8 characters and include letters and numbers.",
      });
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      toast({ title: "Password Updated", description: "Your password has been changed securely." });
    } catch (err: any) {
      const code = err?.code || "";
      const msg =
        code === "auth/wrong-password" || code === "auth/invalid-credential"
          ? "Current password is incorrect."
          : "Could not update password. Please verify your credentials and try again.";
      toast({ variant: "destructive", title: "Password Update Failed", description: msg });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-56" />
        <Card className="rounded-2xl">
          <CardHeader>
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-4 w-2/3 mt-2" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border/80 bg-card px-4 py-3.5 sm:px-5 shadow-xs flex items-center gap-3">
        <span className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shadow-sm shrink-0">
          <UserIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h1 className="font-headline text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">
            Profile Settings
          </h1>
          <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
            Manage your personal info, default delivery address, and security.
          </p>
        </div>
      </div>

      {/* Personal Information */}
      <Card className="rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 bg-muted/35 border-b border-border/80">
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shrink-0 shadow-2xs">
              <UserIcon className="h-4 w-4" />
            </span>
            <div>
              <CardTitle className="text-base sm:text-lg font-bold text-foreground">
                Personal Information
              </CardTitle>
              <CardDescription>Update your contact name, email, and mobile number.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="firstName" className="text-xs font-bold">
                First Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="firstName"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                disabled={isSaving}
                placeholder="e.g. Tanvir"
                className="h-10 rounded-xl"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lastName" className="text-xs font-bold">
                Last Name
              </Label>
              <Input
                id="lastName"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                disabled={isSaving}
                placeholder="e.g. Ahmed"
                className="h-10 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-bold">
                Email <span className="text-destructive">*</span>
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isSaving}
                placeholder="you@example.com"
                className="h-10 rounded-xl"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mobile" className="text-xs font-bold">
                Mobile Number <span className="text-destructive">*</span>
              </Label>
              <Input
                id="mobile"
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                disabled={isSaving}
                placeholder="+880 17XXXXXXXX"
                className="h-10 rounded-xl"
                required
              />
            </div>
          </div>
        </CardContent>
        <CardFooter className="p-4 sm:p-5 bg-muted/20 border-t border-border/80">
          <Button
            onClick={handleSave}
            disabled={isSaving}
            className="rounded-xl font-semibold bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Changes
          </Button>
        </CardFooter>
      </Card>

      {/* Default Shipping Address */}
      <Card className="rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 bg-muted/35 border-b border-border/80">
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shrink-0 shadow-2xs">
              <MapPin className="h-4 w-4" />
            </span>
            <div>
              <CardTitle className="text-base sm:text-lg font-bold text-foreground">
                Default Shipping Address
              </CardTitle>
              <CardDescription>Pre-fills automatically during checkout.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="shipFirstName" className="text-xs font-bold">
                Recipient First Name
              </Label>
              <Input
                id="shipFirstName"
                value={shipFirstName}
                onChange={(e) => setShipFirstName(e.target.value)}
                disabled={isSaving}
                placeholder="First Name"
                className="h-10 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="shipLastName" className="text-xs font-bold">
                Recipient Last Name
              </Label>
              <Input
                id="shipLastName"
                value={shipLastName}
                onChange={(e) => setShipLastName(e.target.value)}
                disabled={isSaving}
                placeholder="Last Name"
                className="h-10 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="shipMobile" className="text-xs font-bold">
                Recipient Phone
              </Label>
              <Input
                id="shipMobile"
                type="tel"
                value={shipMobile}
                onChange={(e) => setShipMobile(e.target.value)}
                disabled={isSaving}
                placeholder="+880 17XXXXXXXX"
                className="h-10 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="country" className="text-xs font-bold">
                Country
              </Label>
              <Input
                id="country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                disabled={isSaving}
                placeholder="Bangladesh"
                className="h-10 rounded-xl"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="street" className="text-xs font-bold">
              Street Address (House, Road, Block / Area)
            </Label>
            <Input
              id="street"
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              disabled={isSaving}
              placeholder="e.g. House 24, Road 7, Block C, Banani"
              className="h-10 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="profile-state" className="text-xs font-bold">
                {isBangladesh ? "Division" : "State / Province"}
              </Label>
              {isBangladesh ? (
                <Select
                  value={state || "Dhaka"}
                  onValueChange={(val) => {
                    const nextDistricts = getDistrictsForDivision(val);
                    const keepCity = nextDistricts.some((d) => d.toLowerCase() === city.toLowerCase());
                    setState(val);
                    if (!keepCity) {
                      setCity("");
                      setUpazila("");
                    }
                  }}
                >
                  <SelectTrigger id="profile-state" className="h-10 rounded-xl">
                    <SelectValue placeholder="Select Division" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {BD_DIVISIONS.map((d) => (
                      <SelectItem key={d.value} value={d.value}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id="profile-state"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  disabled={isSaving}
                  className="h-10 rounded-xl"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-city" className="text-xs font-bold">
                {isBangladesh ? "District" : "City"}
              </Label>
              {isBangladesh ? (
                <Select
                  value={city}
                  onValueChange={(val) => {
                    const nextUpazilas = getUpazilasForDistrict(val);
                    const keepU = nextUpazilas.some((u) => u.toLowerCase() === upazila.toLowerCase());
                    setCity(val);
                    if (!keepU) setUpazila("");
                  }}
                >
                  <SelectTrigger id="profile-city" className="h-10 rounded-xl">
                    <SelectValue placeholder="Select District" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64 rounded-xl">
                    {districtOptions.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id="profile-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  disabled={isSaving}
                  className="h-10 rounded-xl"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="profile-upazila" className="text-xs font-bold">
                {isBangladesh ? "Upazila / Thana" : "Area"}
              </Label>
              {isBangladesh && upazilaOptions.length > 0 ? (
                <Select value={upazila} onValueChange={setUpazila} disabled={!city}>
                  <SelectTrigger id="profile-upazila" className="h-10 rounded-xl">
                    <SelectValue placeholder={city ? "Select Upazila / Thana" : "Select District first"} />
                  </SelectTrigger>
                  <SelectContent className="max-h-64 rounded-xl">
                    {upazilaOptions.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id="profile-upazila"
                  value={upazila}
                  onChange={(e) => setUpazila(e.target.value)}
                  disabled={isSaving}
                  placeholder="Enter Upazila / Thana"
                  className="h-10 rounded-xl"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="zipCode" className="text-xs font-bold">
                Postal Code
              </Label>
              <Input
                id="zipCode"
                value={zipCode}
                onChange={(e) => setZipCode(e.target.value)}
                disabled={isSaving}
                placeholder="e.g. 1213"
                className="h-10 rounded-xl"
              />
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <Label className="text-xs font-bold block">Address Type</Label>
            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Address Type">
              <button
                type="button"
                role="radio"
                aria-checked={addressType === "home"}
                onClick={() => setAddressType("home")}
                className={cn(
                  "h-10 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer",
                  addressType === "home"
                    ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/20"
                    : "border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground"
                )}
              >
                <Home className="h-4 w-4" />
                <span>Home</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={addressType === "office"}
                onClick={() => setAddressType("office")}
                className={cn(
                  "h-10 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer",
                  addressType === "office"
                    ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/20"
                    : "border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground"
                )}
              >
                <Building2 className="h-4 w-4" />
                <span>Office</span>
              </button>
            </div>
          </div>
        </CardContent>
        <CardFooter className="p-4 sm:p-5 bg-muted/20 border-t border-border/80">
          <Button
            onClick={handleSave}
            disabled={isSaving}
            className="rounded-xl font-semibold bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Address
          </Button>
        </CardFooter>
      </Card>

      {/* Password / Security */}
      <Card className="rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 bg-muted/35 border-b border-border/80">
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shrink-0 shadow-2xs">
              <Lock className="h-4 w-4" />
            </span>
            <div>
              <CardTitle className="text-base sm:text-lg font-bold text-foreground">
                Account Security
              </CardTitle>
              <CardDescription>
                {hasPasswordProvider
                  ? "Change your password. Use at least 8 characters including letters and numbers."
                  : "Signed in using an external social provider."}
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        {hasPasswordProvider ? (
          <>
            <CardContent className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="current-password" className="text-xs font-bold">
                    Current Password
                  </Label>
                  <Input
                    id="current-password"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    disabled={isUpdatingPassword}
                    autoComplete="current-password"
                    className="h-10 rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-password" className="text-xs font-bold">
                    New Password
                  </Label>
                  <Input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={isUpdatingPassword}
                    autoComplete="new-password"
                    className="h-10 rounded-xl"
                  />
                </div>
              </div>
            </CardContent>
            <CardFooter className="p-4 sm:p-5 bg-muted/20 border-t border-border">
              <Button
                onClick={handleUpdatePassword}
                disabled={isUpdatingPassword}
                className="rounded-xl font-semibold bg-gradient-to-r from-sky-500 to-blue-600 text-white border-0 shadow-xs hover:opacity-95"
              >
                {isUpdatingPassword && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Update Password
              </Button>
            </CardFooter>
          </>
        ) : (
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center gap-2.5 text-sm text-muted-foreground rounded-xl border border-border bg-muted/30 p-3.5">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
              <span>Your account is authenticated via social sign-in; password management is handled by your identity provider.</span>
            </div>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
