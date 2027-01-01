"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Eye,
  EyeOff,
  Package,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import StatusBadge from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { SchemaBrandNode, SchemaProductNode } from "@/lib/queries/admin";

interface ProductWantedEditorProps {
  brands: SchemaBrandNode[];
  onAddProduct: (brandId: string, name: string) => Promise<void>;
  onRenameProduct: (
    brandId: string,
    productId: string,
    name: string
  ) => Promise<void>;
  onToggleProductHidden: (brandId: string, productId: string) => Promise<void>;
  onDeleteProduct: (brand: SchemaBrandNode, product: SchemaProductNode) => void;
  validateProductName: (
    brandId: string,
    name: string,
    excludeId?: string
  ) => string | null;
}

export default function ProductWantedEditor({
  brands,
  onAddProduct,
  onRenameProduct,
  onToggleProductHidden,
  onDeleteProduct,
  validateProductName,
}: ProductWantedEditorProps) {
  const [selectedBrandId, setSelectedBrandId] = useState<string>(
    brands[0]?.id ?? ""
  );
  const [filterBrandId, setFilterBrandId] = useState<string>("");
  const [showHidden, setShowHidden] = useState(true);
  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const effectiveAddBrandId = useMemo(() => {
    if (selectedBrandId && brands.some((b) => b.id === selectedBrandId)) {
      return selectedBrandId;
    }
    return brands[0]?.id ?? "";
  }, [brands, selectedBrandId]);

  const visibleBrands = useMemo(() => {
    return brands
      .filter((b) => !filterBrandId || b.id === filterBrandId)
      .map((b) => ({
        ...b,
        products: b.products.filter((p) => showHidden || !p.is_hidden),
      }));
  }, [brands, filterBrandId, showHidden]);

  const totalProducts = useMemo(
    () => brands.reduce((acc, b) => acc + b.products.length, 0),
    [brands]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!effectiveAddBrandId) {
      setAddError("Please add a Brand first in the Brands tab.");
      return;
    }
    const validationErr = validateProductName(effectiveAddBrandId, newName);
    if (validationErr) {
      setAddError(validationErr);
      return;
    }

    setAdding(true);
    await onAddProduct(effectiveAddBrandId, newName.trim());
    setNewName("");
    setAdding(false);
  };

  const handleSaveEdit = async (
    brandId: string,
    product: SchemaProductNode
  ) => {
    setEditError(null);
    const trimmed = editingName.trim();
    if (trimmed === product.name) {
      setEditingId(null);
      return;
    }
    const validationErr = validateProductName(brandId, trimmed, product.id);
    if (validationErr) {
      setEditError(validationErr);
      return;
    }

    setSavingId(product.id);
    await onRenameProduct(brandId, product.id, trimmed);
    setSavingId(null);
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {/* Add Product Wanted Card */}
      <div className="bg-surface rounded-lg border border-border p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Package className="w-4 h-4 text-accent" />
              Add Product Wanted
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Products added here appear in the Buyer form&apos;s{" "}
              <strong>Product Wanted</strong> and{" "}
              <strong>Product Ordered</strong> dropdowns under the chosen Brand.
            </p>
          </div>
          <span className="text-xs font-mono text-muted">
            {totalProducts} total {totalProducts === 1 ? "product" : "products"}
          </span>
        </div>

        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 sm:grid-cols-[220px_1fr_auto] gap-3 items-start"
        >
          <Select
            aria-label="Select brand for new product wanted"
            value={effectiveAddBrandId}
            onChange={(e) => {
              setSelectedBrandId(e.target.value);
              setAddError(null);
            }}
            disabled={brands.length === 0 || adding}
          >
            {brands.length === 0 ? (
              <option value="">No brands yet</option>
            ) : (
              brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.is_hidden ? " (Hidden)" : ""}
                </option>
              ))
            )}
          </Select>

          <div>
            <Input
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                if (addError) setAddError(null);
              }}
              placeholder="Enter Product Wanted name (e.g. Airdopes 141)..."
              disabled={brands.length === 0 || adding}
            />
            {addError && (
              <p className="text-xs text-danger mt-1">{addError}</p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            loading={adding}
            disabled={brands.length === 0 || !newName.trim()}
            className="h-11"
          >
            {!adding && <Plus className="w-4 h-4" />}
            Add Product
          </Button>
        </form>
      </div>

      {/* Filter Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:w-64">
          <Select
            aria-label="Filter Product Wanted by brand"
            value={filterBrandId}
            onChange={(e) => setFilterBrandId(e.target.value)}
          >
            <option value="">All Brands ({brands.length})</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.products.length})
              </option>
            ))}
          </Select>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setShowHidden((prev) => !prev)}
        >
          {showHidden ? (
            <>
              <EyeOff className="w-3.5 h-3.5" /> Hide Hidden Items
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5" /> Show Hidden Items
            </>
          )}
        </Button>
      </div>

      {/* Grouped Product Wanted List */}
      {brands.length === 0 ? (
        <div className="bg-surface rounded-lg border border-border p-8 text-center text-sm text-muted">
          No brands yet. Add a Brand in the{" "}
          <strong>Brands, Products &amp; ASINs</strong> tab first.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleBrands.map((brand) => (
            <div
              key={brand.id}
              className="bg-surface rounded-lg border border-border overflow-hidden"
            >
              <div className="px-5 py-3 bg-surface-2/70 border-b border-border flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-semibold text-foreground truncate">
                    {brand.name}
                  </span>
                  {brand.is_hidden && (
                    <StatusBadge label="Brand Hidden" variant="neutral" />
                  )}
                </div>
                <span className="text-xs font-mono text-muted flex-shrink-0">
                  {brand.products.length}{" "}
                  {brand.products.length === 1 ? "product" : "products"}
                </span>
              </div>

              {brand.products.length === 0 ? (
                <div className="px-5 py-4 text-xs text-muted">
                  No products under this brand yet.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {brand.products.map((product) => {
                    const isEditing = editingId === product.id;
                    const isSaving = savingId === product.id;

                    return (
                      <div
                        key={product.id}
                        className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          product.is_hidden ? "opacity-60" : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <Input
                                  type="text"
                                  value={editingName}
                                  onChange={(e) => {
                                    setEditingName(e.target.value);
                                    if (editError) setEditError(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      void handleSaveEdit(brand.id, product);
                                    } else if (e.key === "Escape") {
                                      setEditingId(null);
                                      setEditError(null);
                                    }
                                  }}
                                  autoFocus
                                  className="h-9 text-sm"
                                />
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  loading={isSaving}
                                  onClick={() =>
                                    void handleSaveEdit(brand.id, product)
                                  }
                                >
                                  {!isSaving && <Check className="w-3.5 h-3.5" />}
                                  Save
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isSaving}
                                  onClick={() => {
                                    setEditingId(null);
                                    setEditError(null);
                                  }}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                              {editError && (
                                <p className="text-xs text-danger">
                                  {editError}
                                </p>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`text-sm font-medium text-foreground ${
                                  product.is_hidden ? "line-through" : ""
                                }`}
                              >
                                {product.name}
                              </span>
                              <span className="text-xs font-mono text-muted">
                                ({product.asins.length}{" "}
                                {product.asins.length === 1 ? "ASIN" : "ASINs"})
                              </span>
                              {product.is_hidden ? (
                                <StatusBadge label="Hidden" variant="neutral" />
                              ) : (
                                <StatusBadge label="Visible" variant="success" />
                              )}
                            </div>
                          )}
                        </div>

                        {!isEditing && (
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingId(product.id);
                                setEditingName(product.name);
                                setEditError(null);
                              }}
                              title="Edit Product Wanted name"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </Button>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                void onToggleProductHidden(brand.id, product.id)
                              }
                              title={
                                product.is_hidden
                                  ? "Show in buyer dropdown"
                                  : "Hide from buyer dropdown"
                              }
                            >
                              {product.is_hidden ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </Button>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => onDeleteProduct(brand, product)}
                              className="text-danger hover:bg-danger-soft"
                              title="Delete Product Wanted"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
