import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

/**
 * Helper: parse items value from DB safely.
 * Handles: string (TEXT column), object/array (JSON column), null, undefined.
 */
function parseItems(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "object") return Array.isArray(value) ? value : [];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

const Cart = sequelize.define(
  "Cart",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "Users",
        key: "id"
      }
    },
    items: {
      // Dùng TEXT thay vì JSON để tương thích mọi phiên bản MySQL/XAMPP
      type: DataTypes.TEXT("long"),
      allowNull: true,
      get() {
        const value = this.getDataValue("items");
        return parseItems(value);
      },
      set(value) {
        // Luôn lưu dưới dạng chuỗi JSON string vào DB
        const arr = parseItems(value);
        this.setDataValue("items", JSON.stringify(arr));
      }
    },
    total: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
      get() {
        const value = this.getDataValue("total");
        return value ? Number(value) : 0;
      }
    },
    status: {
      type: DataTypes.ENUM("active", "checkout", "abandoned"),
      allowNull: false,
      defaultValue: "active"
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    },
    updated_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    }
  },
  {
    tableName: "carts",
    freezeTableName: true,
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    hooks: {
      beforeSave: (instance) => {
        if (instance.total) {
          instance.total = Number(instance.total);
        }

        if (instance.changed("items")) {
          const items = parseItems(instance.getDataValue("items"));
          const total = items.reduce((sum, item) => {
            return sum + Number(item.price || 0) * Number(item.quantity || 0);
          }, 0);
          instance.total = total;
        }
      }
    }
  }
);

export default Cart;
