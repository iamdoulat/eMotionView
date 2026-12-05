

"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { type Order } from "@/lib/placeholder-data";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MoreHorizontal, Search, FileText, Loader2, Printer } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format } from 'date-fns';
import { collection, getDocs, doc, setDoc, docToJSON } from '@/lib/db';
import { db } from '@/lib/db';
import { getOrderTransactionId, generateTransactionId } from '@/lib/trx-id';
import { RecentPurchaseNotificationsSection } from '@/components/admin/recent-purchase-notifications-section';

type StatusFilter = "all" | Order['status'];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [orderToEdit, setOrderToEdit] = useState<Order | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    const fetchOrders = async () => {
        setIsLoading(true);
        try {
            const ordersSnapshot = await getDocs(collection(db, 'orders'));
            const ordersList = ordersSnapshot.docs.map(doc => docToJSON(doc) as Order);
            setOrders(ordersList);
        } catch (error) {
            console.error("Failed to fetch orders:", error);
        } finally {
            setIsLoading(false);
        }
    }
    fetchOrders();
  }, []);

  const filteredOrders = useMemo(() => {
    return orders
      .filter(order => filter === 'all' || order.status === filter)
      .filter(order =>
        order.orderNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        order.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        getOrderTransactionId(order).toLowerCase().includes(searchTerm.toLowerCase())
      )
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [orders, filter, searchTerm]);

  const handleSaveChanges = async () => {
    if (!orderToEdit) return;

    const trxId = getOrderTransactionId(orderToEdit) || generateTransactionId(orderToEdit.paymentMethod);
    const finalOrderToSave: Order = {
      ...orderToEdit,
      paymentDetails: {
        ...(orderToEdit.paymentDetails || { method: orderToEdit.paymentMethod || 'cod', status: orderToEdit.paymentStatus || 'pending' }),
        status: orderToEdit.paymentStatus || 'pending',
        transactionId: trxId,
        trxID: trxId,
      },
    };
    
    const docRef = doc(db, 'orders', finalOrderToSave.id);
    await setDoc(docRef, finalOrderToSave, { merge: true });

    // Trigger status change notification based on admin matrix settings
    let eventName: string | null = null;
    if (finalOrderToSave.status === 'Cancelled') eventName = 'order_cancelled';
    else if (finalOrderToSave.status === 'Shipped') eventName = 'order_shipped';
    else if (finalOrderToSave.status === 'Delivered') eventName = 'order_delivered';
    else if (finalOrderToSave.status === 'Processing') eventName = 'order_processing';
    else if (finalOrderToSave.status === 'Pending') eventName = 'order_pending';

    if (eventName) {
      fetch('/api/notifications/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: eventName, order: finalOrderToSave }),
      }).catch(console.error);
    }

    setOrders(orders.map(o => o.id === finalOrderToSave.id ? finalOrderToSave : o));
    setOrderToEdit(null);
  };
  
  const getStatusVariant = (status: Order['status']) => {
    switch (status) {
      case 'Delivered':
        return 'default';
      case 'Pending':
      case 'Shipped':
      case 'Processing':
        return 'secondary';
      case 'Cancelled':
        return 'destructive';
      default:
        return 'outline';
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle>Orders</CardTitle>
              <CardDescription>Manage your customer orders here.</CardDescription>
            </div>
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search by Order # or Customer..." className="pl-8" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={filter} onValueChange={(value) => setFilter(value as StatusFilter)}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="Pending">Pending</TabsTrigger>
              <TabsTrigger value="Processing">Processing</TabsTrigger>
              <TabsTrigger value="Shipped">Shipped</TabsTrigger>
              <TabsTrigger value="Delivered">Delivered</TabsTrigger>
              <TabsTrigger value="Cancelled">Cancelled</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="border rounded-md mt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                    <TableRow>
                        <TableCell colSpan={6} className="h-24 text-center">
                            <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                        </TableCell>
                    </TableRow>
                ) : filteredOrders.length > 0 ? filteredOrders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-medium">
                      <div className="space-y-0.5">
                        <span className="font-bold text-xs">{order.orderNumber}</span>
                        {(() => {
                          const trxId = getOrderTransactionId(order);
                          return trxId ? (
                            <span className="block font-mono text-[10px] text-muted-foreground">
                              Trx: {trxId}
                            </span>
                          ) : null;
                        })()}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-9 w-9">
                          <AvatarImage src={order.customerAvatar} alt={order.customerName} data-ai-hint="person face" />
                          <AvatarFallback>{order.customerName.split(' ').map(n => n[0]).join('')}</AvatarFallback>
                        </Avatar>
                        <span>{order.customerName}</span>
                      </div>
                    </TableCell>
                    <TableCell>{format(new Date(order.date), "PPP")}</TableCell>
                    <TableCell>
                      <Badge variant={getStatusVariant(order.status)}>{order.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">${order.total.toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button aria-haspopup="true" size="icon" variant="ghost">
                            <MoreHorizontal className="h-4 w-4" />
                            <span className="sr-only">Toggle menu</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuItem asChild>
                            <Link href={`/invoice/${order.id}`} target="_blank">
                              <Printer className="mr-2 h-4 w-4 text-purple-600" />
                              Store Invoice
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <Link href={`/account/orders/${order.id}`}><FileText className="mr-2 h-4 w-4" />View Details</Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setOrderToEdit(order)}>
                            Update Status
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )) : (
                   <TableRow>
                        <TableCell colSpan={6} className="h-24 text-center">
                            No results found.
                        </TableCell>
                    </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!orderToEdit} onOpenChange={(open) => !open && setOrderToEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Order Status</DialogTitle>
            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
              <span>Order #{orderToEdit?.orderNumber}</span>
              <span>•</span>
              <span className="font-mono">Trx: {getOrderTransactionId(orderToEdit)}</span>
            </div>
          </DialogHeader>
          {orderToEdit && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="status">Order Status</Label>
                <Select
                  value={orderToEdit.status}
                  onValueChange={(value: Order['status']) => setOrderToEdit({ ...orderToEdit, status: value })}
                >
                  <SelectTrigger id="status">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Processing">Processing</SelectItem>
                    <SelectItem value="Shipped">Shipped</SelectItem>
                    <SelectItem value="Delivered">Delivered</SelectItem>
                    <SelectItem value="Cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOrderToEdit(null)}>Cancel</Button>
            <Button onClick={handleSaveChanges}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RecentPurchaseNotificationsSection />
    </div>
  );
}
