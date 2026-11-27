from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
import io
import psycopg2
from psycopg2.extras import RealDictCursor

# Khởi tạo ứng dụng FastAPI
app = FastAPI(
    title="FMCG OLAP & Data Ingestion API",
    version="1.0.0",
    description="Backend API phục vụ nạp dữ liệu Excel/CSV và truy vấn Analytics"
)

# Cấu hình CORS để Frontend/Trình duyệt truy cập được
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# CẤU HÌNH KẾT NỐI POSTGRESQL (Thay thông tin của bạn vào đây)
DB_CONFIG = {
    "dbname": "enterprise_olap_db",
    "user": "postgres",
    "password": "1122",  # <--- THAY MẬT KHẨU CỦA BẠN
    "host": "localhost",
    "port": "5432"
}

def get_db_connection():
    return psycopg2.connect(**DB_CONFIG, cursor_factory=RealDictCursor)

# 1. API Endpoint: Kiểm tra trạng thái Server
@app.get("/")
def read_root():
    return {"status": "online", "message": "FMCG Analytics Engine is running!"}

async def process_sales_upload(file: UploadFile):
    # Kiểm tra định dạng file
    filename = (file.filename or "").lower()
    if not (filename.endswith(".csv") or filename.endswith(".xlsx") or filename.endswith(".xls")):
        raise HTTPException(status_code=400, detail="Hệ thống chỉ hỗ trợ file .csv, .xls hoặc .xlsx")
    
    try:
        contents = await file.read()
        
        # Đọc file bằng Pandas
        if filename.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(contents))
        else:
            df = pd.read_excel(io.BytesIO(contents))
            
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Ghi dữ liệu vào Bảng Staging (raw_sales_import)
        for _, row in df.iterrows():
            cur.execute("""
                INSERT INTO public.raw_sales_import 
                (transaction_date, group_name, legal_entity_name, region, distributor_id, customer_id, customer_name, brand, product_id, product_name, quantity, net_sales)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                row.get('transaction_date'), 
                row.get('group_name', 'Enterprise Group'), 
                row.get('legal_entity_name'), 
                row.get('region'), 
                row.get('distributor_id'), 
                row.get('customer_id'), 
                row.get('customer_name'), 
                row.get('brand'), 
                row.get('product_id'), 
                row.get('product_name'), 
                row.get('quantity'), 
                row.get('net_sales')
            ))
        
        # Kích hoạt Stored Function tự động đẩy dữ liệu sang Master Table
        cur.execute("SELECT public.fn_ingest_raw_sales();")
        result = cur.fetchone()
        inserted_count = result['fn_ingest_raw_sales'] if result else 0
        
        conn.commit()
        cur.close()
        conn.close()
        
        return {
            "status": "success", 
            "message": f"Nạp thành công {inserted_count} dòng dữ liệu vào OLAP Engine!",
            "file_processed": file.filename
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý nạp file: {str(e)}")


@app.post("/api/v1/import")
async def import_data(file: UploadFile = File(...)):
    return await process_sales_upload(file)


@app.post("/api/v1/data/upload-sales")
async def upload_sales_data(file: UploadFile = File(...)):
    return await process_sales_upload(file)
