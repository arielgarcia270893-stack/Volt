import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Private pilot state only. Production bookings, access control and payments
// will use normalized tables and server-authorized operations.
export const demoState = sqliteTable("demo_state", {
  userId: text("user_id").primaryKey(),
  revision: integer("revision").notNull(),
  payload: text("payload").notNull(),
  updatedAt: text("updated_at").notNull(),
});

// Single driver of the private Volt pilot. The first verified owner session
// binds the stable Site identity; the database never stores credentials.
export const driverAccess = sqliteTable("driver_access", {
  slot: text("slot").primaryKey(),
  userId: text("user_id").notNull(),
  claimedAt: text("claimed_at").notNull(),
});

export const voltVault = sqliteTable("volt_vault", {
  owner: text("owner").primaryKey(),
  sealed: text("sealed").notNull(),
  verified: text("verified").notNull()
});

export const charges = sqliteTable("volt_charges",{
 id:text("id").primaryKey(),owner:text("owner").notNull(),booking:text("booking").notNull(),
 passenger:text("passenger").notNull(),ride:text("ride").notNull(),cents:integer("cents").notNull(),
 method:text("method").notNull(),state:text("state").notNull(),remote:text("remote").unique(),
 url:text("url"),updated:integer("updated").notNull(),created:integer("created").notNull(),
 mode:text("mode").notNull().default("production")
});

export const voltPush = sqliteTable("volt_push",{
 id:text("id").primaryKey(),owner:text("owner").notNull(),sealed:text("sealed").notNull()
});
