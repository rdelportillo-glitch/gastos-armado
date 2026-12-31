// Conversión entre columnas de Postgres (snake_case) y el modelo en memoria
// que usan los componentes de la app (camelCase) — el mismo "shape" que
// tenía el prototipo, para no tener que reescribir las vistas.

export const rowToTechnician = (r) => ({
  id: r.id, code: r.code, name: r.name, document: r.document, phone: r.phone,
  city: r.city, department: r.department, zone: r.zone, entryDate: r.entry_date, status: r.status,
  exitDate: r.exit_date, type: r.type, notes: r.notes, category: r.category || "Técnico de campo",
  plate: r.plate, contractType: r.contract_type, picoPlacaDay: r.pico_placa_day, transportMode: r.transport_mode,
  capacityMinutes: r.capacity_minutes === null || r.capacity_minutes === undefined ? null : Number(r.capacity_minutes),
  residence: r.residence, bankAccount: r.bank_account, bankAccountType: r.bank_account_type, idType: r.id_type || "", bankCode: r.bank_code || "", holderFirstName: r.holder_first_name || "", holderLastName: r.holder_last_name || "",
  extremeUser: r.extreme_user,
  assignOrder: r.assign_order === null || r.assign_order === undefined ? null : Number(r.assign_order),
  coordinator: r.coordinator, operationSite: r.operation_site || "Disponible",
  familyContactPhone: r.family_contact_phone, familyContactName: r.family_contact_name || "", familyContactRelationship: r.family_contact_relationship || "", birthDate: r.birth_date || null, planDatosDirecto: !!r.plan_datos_directo,
  usaAppBiver: !!r.usa_app_biver, appBiverId: r.app_biver_id || "",
});
export const technicianToRow = (t) => ({
  id: t.id, code: t.code, name: t.name, document: t.document, phone: t.phone,
  city: t.city, department: t.department || null, zone: t.zone, entry_date: t.entryDate || null, status: t.status,
  exit_date: t.exitDate || null, type: t.type, notes: t.notes, category: t.category || "Técnico de campo",
  plate: t.plate || null, contract_type: t.contractType || null, pico_placa_day: t.picoPlacaDay || null,
  transport_mode: t.transportMode || null,
  capacity_minutes: t.capacityMinutes === "" || t.capacityMinutes === null || t.capacityMinutes === undefined ? null : Number(t.capacityMinutes),
  residence: t.residence || null, bank_account: t.bankAccount || null, bank_account_type: t.bankAccountType || null, id_type: t.idType || null, bank_code: t.bankCode || null, holder_first_name: t.holderFirstName || null, holder_last_name: t.holderLastName || null,
  extreme_user: t.extremeUser || null,
  assign_order: t.assignOrder === "" || t.assignOrder === null || t.assignOrder === undefined ? null : Number(t.assignOrder),
  coordinator: t.coordinator || null, operation_site: t.operationSite || "Disponible",
  family_contact_phone: t.familyContactPhone || null, family_contact_name: String(t.familyContactName || "").trim() || null, family_contact_relationship: String(t.familyContactRelationship || "").trim() || null, birth_date: t.birthDate || null, plan_datos_directo: !!t.planDatosDirecto,
  usa_app_biver: !!t.usaAppBiver, app_biver_id: String(t.appBiverId || "").trim() || null,
});

export const rowToCategory = (r) => ({ id: r.id, name: r.name, active: r.active });
export const categoryToRow = (c) => ({ id: c.id, name: c.name, active: c.active });

export const rowToSubcategory = (r) => ({ id: r.id, categoryId: r.category_id, name: r.name, tipo: r.tipo, active: r.active, trackStock: r.track_stock === true });
export const subcategoryToRow = (s) => ({ id: s.id, category_id: s.categoryId, name: s.name, tipo: s.tipo, active: s.active, track_stock: s.trackStock === true });

export const rowToProduct = (r) => ({ id: r.id, subcategoryId: r.subcategory_id, name: r.name, active: r.active, trackStock: r.track_stock === true, inCatalog: r.in_catalog === true, photoPath: r.photo_path || null });
export const productToRow = (p) => ({ id: p.id, subcategory_id: p.subcategoryId, name: p.name, active: p.active, track_stock: p.trackStock === true, in_catalog: p.inCatalog === true, photo_path: p.photoPath || null });

export const rowToExpense = (r) => ({
  id: r.id, date: r.date, technicianId: r.technician_id, supplierId: r.supplier_id || null, categoryId: r.category_id,
  subcategoryId: r.subcategory_id, productId: r.product_id, conceptManual: r.concept_manual,
  quantity: Number(r.quantity), unitValue: Number(r.unit_value), totalValue: Number(r.total_value),
  observation: r.observation, attachmentName: r.attachment_name, responsibleUserId: r.responsible_user_id,
  status: r.status, annulReason: r.annul_reason, annulUserId: r.annul_user_id, annulDate: r.annul_date,
  createdAt: r.created_at, bankSentAt: r.bank_sent_at || null, bankSentBy: r.bank_sent_by || null, bankMovementId: r.bank_movement_id || null,
  budget: r.budget || "", // presupuesto: Operaciones o Comercial (sql/130)
});
// total_value es una columna generada por Postgres: nunca se envía en el insert/update.
export const expenseToRow = (e) => ({
  id: e.id, date: e.date, technician_id: e.technicianId || null, supplier_id: e.supplierId || null, category_id: e.categoryId,
  subcategory_id: e.subcategoryId, product_id: e.productId || null, concept_manual: e.conceptManual || null,
  quantity: e.quantity, unit_value: e.unitValue, observation: e.observation || null,
  attachment_name: e.attachmentName || null, responsible_user_id: e.responsibleUserId,
  status: e.status, annul_reason: e.annulReason || null, annul_user_id: e.annulUserId || null,
  annul_date: e.annulDate || null, bank_sent_at: e.bankSentAt || null, bank_sent_by: e.bankSentBy || null, bank_movement_id: e.bankMovementId || null,
  budget: e.budget || null,
});

export const rowToAsset = (r) => ({
  id: r.id, code: r.code, type: r.type, brand: r.brand, model: r.model, serial: r.serial,
  value: Number(r.value || 0), purchaseDate: r.purchase_date, technicianId: r.technician_id,
  deliveryDate: r.delivery_date, status: r.status, department: r.department, history: [],
});
export const assetToRow = (a) => ({
  id: a.id, code: a.code, type: a.type, brand: a.brand, model: a.model, serial: a.serial,
  value: a.value || 0, purchase_date: a.purchaseDate || null, technician_id: a.technicianId || null,
  delivery_date: a.deliveryDate || null, status: a.status, department: a.department || null,
});

export const rowToAssignment = (r) => ({
  assetId: r.asset_id, technicianId: r.technician_id, from: r.from_date, to: r.to_date, userId: r.assigned_by,
  createdAt: r.created_at,
});

// clientName: empresa del usuario con rol "cliente" (ej. JAMAR). technicianId: ficha de Personal del usuario con rol "tecnico".
export const rowToProfile = (r) => ({ id: r.id, name: r.name, username: r.username, role: r.role, active: r.active, clientName: r.client_name || "", technicianId: r.technician_id || null });
export const profileToRow = (u) => ({ id: u.id, name: u.name, username: u.username, role: u.role, active: u.active, client_name: u.clientName || null, technician_id: u.technicianId || null });

export const rowToAudit = (r) => {
  const d = new Date(r.created_at);
  return {
    id: r.id, userId: r.user_id, action: r.action, record: r.record, oldValue: r.old_value, newValue: r.new_value,
    date: d.toISOString().slice(0, 10), time: d.toTimeString().slice(0, 5),
  };
};
export const auditToRow = (a) => ({ id: a.id, user_id: a.userId, action: a.action, record: a.record, old_value: a.oldValue, new_value: a.newValue });

export const rowToService = (r) => ({
  id: r.id, date: r.date, technicianId: r.technician_id, serviceType: r.service_type,
  productId: r.product_id, observacionTrabajo: r.observacion_trabajo, armado: r.armado,
  quantity: Number(r.quantity), observation: r.observation, responsibleUserId: r.responsible_user_id, createdAt: r.created_at,
  servicioExterno: r.servicio_externo, productoExternoCodigo: r.producto_externo_codigo, productoExternoNombre: r.producto_externo_nombre,
  clienteNombre: r.cliente_nombre, direccion: r.direccion, departamentoExterno: r.departamento_externo, ciudadExterna: r.ciudad_externa,
  tecnico2Nombre: r.tecnico2_nombre, tecnico3Nombre: r.tecnico3_nombre, estadoExtreme: r.estado_extreme,
  causalExtreme: r.causal_extreme, diagnostico: r.diagnostico, causalAuditada: r.causal_auditada, fechaProg: r.fecha_prog,
  estadoGestion: r.estado_gestion || "Realizado", rutaOrden: r.ruta_orden, tiempoMin: r.tiempo_min, asig: r.asig || null,
  finalizedAt: r.finalized_at || null, finalizedBy: r.finalized_by || null,
});
export const serviceToRow = (s) => ({
  id: s.id, date: s.date, technician_id: s.technicianId, service_type: s.serviceType || null,
  product_id: s.productId || null, observacion_trabajo: s.observacionTrabajo || null, armado: s.armado || null,
  quantity: s.quantity, observation: s.observation || null, responsible_user_id: s.responsibleUserId,
  servicio_externo: s.servicioExterno || null, producto_externo_codigo: s.productoExternoCodigo || null,
  producto_externo_nombre: s.productoExternoNombre || null, cliente_nombre: s.clienteNombre || null, direccion: s.direccion || null,
  departamento_externo: s.departamentoExterno || null, ciudad_externa: s.ciudadExterna || null,
  tecnico2_nombre: s.tecnico2Nombre || null, tecnico3_nombre: s.tecnico3Nombre || null, estado_extreme: s.estadoExtreme || null,
  causal_extreme: s.causalExtreme || null, diagnostico: s.diagnostico || null, causal_auditada: s.causalAuditada || null,
  fecha_prog: s.fechaProg || null,
  estado_gestion: s.estadoGestion || "Realizado", ruta_orden: s.rutaOrden ?? null, tiempo_min: s.tiempoMin ?? null, asig: s.asig || null,
  finalized_at: s.finalizedAt || null, finalized_by: s.finalizedBy || null,
});

export const rowToStockMovement = (r) => ({
  id: r.id, type: r.type, date: r.date, subcategoryId: r.subcategory_id, productId: r.product_id,
  quantity: Number(r.quantity), technicianId: r.technician_id, unitCost: r.unit_cost === null ? null : Number(r.unit_cost),
  supplier: r.supplier, observation: r.observation, responsibleUserId: r.responsible_user_id, createdAt: r.created_at,
  status: r.status || "Activo", annulReason: r.annul_reason, annulUserId: r.annul_user_id, annulDate: r.annul_date,
  relatedExpenseId: r.related_expense_id, consecutive: r.consecutive, relatedMovementId: r.related_movement_id || null,
  department: r.department || null, // solo en los envíos a un departamento (sql/119)
});
export const stockMovementToRow = (m) => ({
  id: m.id, type: m.type, date: m.date, subcategory_id: m.subcategoryId, product_id: m.productId || null,
  quantity: m.quantity, technician_id: m.technicianId || null, unit_cost: m.unitCost === null || m.unitCost === undefined ? null : m.unitCost,
  supplier: m.supplier || null, observation: m.observation || null, responsible_user_id: m.responsibleUserId,
  status: m.status || "Activo", annul_reason: m.annulReason || null, annul_user_id: m.annulUserId || null,
  annul_date: m.annulDate || null, related_expense_id: m.relatedExpenseId || null, consecutive: m.consecutive || null, related_movement_id: m.relatedMovementId || null,
  ...(m.department ? { department: m.department } : {}),
});

export const rowToCausal = (r) => ({ id: r.id, name: r.name, active: r.active, paymentType: r.payment_type || "", gestion: r.gestion || "", ...(typeof r.aplica_auditoria === "boolean" ? { aplicaAuditoria: r.aplica_auditoria } : {}) });
export const causalToRow = (c) => ({ id: c.id, name: c.name, active: c.active, payment_type: c.paymentType || null, gestion: c.gestion || null, ...(typeof c.aplicaAuditoria === "boolean" ? { aplica_auditoria: c.aplicaAuditoria } : {}) });

export const rowToAssetType = (r) => ({ id: r.id, name: r.name, active: r.active });
export const assetTypeToRow = (t) => ({ id: t.id, name: t.name, active: t.active });

// Proveedores (categoría Gastos): se les paga un gasto igual que a una persona de Personal.
export const rowToSupplier = (r) => ({
  id: r.id, name: r.name, idType: r.id_type || "", idNumber: r.id_number || "", holderFirstName: r.holder_first_name || "", holderLastName: r.holder_last_name || "",
  bankCode: r.bank_code || "", accountType: r.account_type || "", accountNumber: r.account_number || "", observations: r.observations || "", status: r.status || "Activo",
});
export const supplierToRow = (s) => ({
  id: s.id, name: s.name, id_type: s.idType || null, id_number: s.idNumber || null, holder_first_name: s.holderFirstName || null, holder_last_name: s.holderLastName || null,
  bank_code: s.bankCode || null, account_type: s.accountType || null, account_number: s.accountNumber || null, observations: s.observations || null, status: s.status || "Activo",
});
