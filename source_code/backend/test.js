/**
 * Script chuyển đổi cột `items` trong bảng `carts` từ JSON sang LONGTEXT.
 * Chạy 1 lần duy nhất: node migrate_cart_items.js
 * 
 * Mục đích: Đảm bảo tương thích mọi phiên bản MySQL/XAMPP.
 * - MySQL < 5.7.8 không hỗ trợ kiểu JSON → lỗi 500
 * - Dùng LONGTEXT + serialize/deserialize thủ công → hoạt động trên mọi máy
 */
import sequelize from './config/database.js'
import dotenv from 'dotenv'

dotenv.config()

async function migrate() {
  try {
    await sequelize.authenticate()
    console.log('✅ Kết nối database thành công!')

    // Bước 1: Kiểm tra kiểu cột hiện tại
    const [columns] = await sequelize.query(
      `SELECT COLUMN_NAME, DATA_TYPE, COLUMN_TYPE 
       FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA = '${process.env.DB_NAME}' 
         AND TABLE_NAME = 'carts' 
         AND COLUMN_NAME = 'items'`
    )

    if (columns.length === 0) {
      console.log('⚠️ Không tìm thấy cột items trong bảng carts!')
      process.exit(1)
    }

    const currentType = columns[0].DATA_TYPE.toLowerCase()
    console.log(`📋 Kiểu cột hiện tại: ${columns[0].COLUMN_TYPE}`)

    if (currentType === 'longtext' || currentType === 'text') {
      console.log('✅ Cột items đã là TEXT rồi, không cần migrate.')
      process.exit(0)
    }

    // Bước 2: Đổi kiểu cột từ JSON sang LONGTEXT
    console.log('🔄 Đang chuyển đổi cột items từ JSON sang LONGTEXT...')
    await sequelize.query(
      `ALTER TABLE carts MODIFY COLUMN items LONGTEXT NOT NULL`
    )
    console.log('✅ Chuyển đổi cột items sang LONGTEXT thành công!')

    // Bước 3: Kiểm tra và đảm bảo dữ liệu cũ hợp lệ
    const [rows] = await sequelize.query(`SELECT id, items FROM carts`)
    let fixedCount = 0

    for (const row of rows) {
      try {
        const val = row.items
        if (val === null || val === undefined || val === '') {
          await sequelize.query(`UPDATE carts SET items = '[]' WHERE id = ?`, {
            replacements: [row.id]
          })
          fixedCount++
        } else if (typeof val === 'string') {
          // Kiểm tra parse được không
          JSON.parse(val)
        } else if (typeof val === 'object') {
          // Object → stringify lại
          await sequelize.query(`UPDATE carts SET items = ? WHERE id = ?`, {
            replacements: [JSON.stringify(val), row.id]
          })
          fixedCount++
        }
      } catch {
        // Parse fail → reset về []
        await sequelize.query(`UPDATE carts SET items = '[]' WHERE id = ?`, {
          replacements: [row.id]
        })
        fixedCount++
      }
    }

    console.log(`✅ Đã kiểm tra ${rows.length} bản ghi, sửa ${fixedCount} bản ghi.`)
    console.log('🎉 Migration hoàn tất! Cột items giờ tương thích mọi phiên bản MySQL.')

  } catch (error) {
    console.error('❌ Migration thất bại:', error.message)
  } finally {
    await sequelize.close()
    process.exit(0)
  }
}

migrate()
