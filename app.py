from flask import Flask, render_template, request, jsonify
import json
import os
from datetime import datetime

app = Flask(__name__)

# 确保快照保存目录存在
SAVE_DIR = os.path.join(os.path.dirname(__file__), 'saved_configs')
os.makedirs(SAVE_DIR, exist_ok=True)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/save_pose', methods=['POST'])
def save_pose():
    """接收前端传来的当前船体与平台位姿参数，保存为 JSON 方便复现"""
    data = request.json
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = os.path.join(SAVE_DIR, f"pose_{timestamp}.json")
    with open(filename, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=4, ensure_ascii=False)
    return jsonify({"status": "success", "file": f"pose_{timestamp}.json"})

if __name__ == '__main__':
    # 启动本地服务，访问 http://127.0.0.1:5000
    app.run(debug=True, host='0.0.0.0', port=5000)
