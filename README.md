# 传感与测控技术复习网站

一个无需后端和构建工具的静态复习网站，包含六章知识点、40 道工作区原题、100 道 AI 单选题和 30 道 AI 判断题。支持章节练习、随机自测、按题号选题、选项打乱、判断题、错题回顾与导出、夜间模式，以及可配置模型 API 的旁路 AI 助教。

这个项目的重点是缩短从“看知识点”到“做题验证”的路径：每个知识模块都能找到对应例题，每次作答都会即时给出答案和解析，并自动记录已掌握内容与错题。页面同时适配桌面和手机，不需要注册、后端服务或数据库。

阅读进度、已掌握状态、错题本和主题选择只保存在当前浏览器。右侧 AI 助教默认不会发送任何内容，只有在用户自行配置模型 API 并主动提问时才会请求对应服务。

GitHub 公开版本仅包含复习网站本身；原始课件、PDF 和 Word 文档保留在本地工作区，不会随仓库发布。

## 使用范围与免责声明

本项目仅适用于厦门理工学院《传感与测控技术》课程的个人学习与复习，属于个人非官方整理，不代表学校、学院或任课教师，也不应作为课程成绩、考试范围或标准答案的官方依据。

网站中的知识点、题目、答案、解析及 AI 生成内容仅供复习参考，可能存在遗漏、错误或更新不及时。使用前请以课程课件、教材、任课教师要求及学校正式通知为准。

本项目按现状提供，不保证内容绝对准确、服务持续可用或适用于其他课程。因使用、无法使用或依赖本网站内容而产生的任何直接或间接损失，项目作者不承担任何责任；配置第三方模型 API 时产生的内容、费用和服务问题亦由使用者自行判断并承担。

## 在线访问

部署完成后访问：

<https://ary622.github.io/Sensor/>

网站全部使用相对路径，可直接部署在 GitHub Pages 的项目子路径 `/Sensor/` 下。

## 本地运行

推荐使用任意静态文件服务器：

```powershell
python -m http.server 8000 --directory 复习网站
```

然后打开 <http://localhost:8000/>。也可以直接双击 `复习网站/index.html`，核心功能均可离线使用。

## 自动部署

仓库使用 GitHub Actions 将 `复习网站` 目录作为静态站点发布，不需要 Node.js、打包步骤或额外依赖。

- 工作流：`.github/workflows/deploy-pages.yml`
- 触发条件：推送到 `main` 分支，或手动运行 `workflow_dispatch`
- 发布目录：`复习网站`
- 权限：仅授予读取代码、上传 Pages 产物和部署 Pages 所需的权限

首次部署前，在 GitHub 仓库中进入 **Settings → Pages → Build and deployment**，将 **Source** 设置为 **GitHub Actions**。

## 更新网站

修改 `复习网站` 内的 HTML、CSS、JavaScript 或资源文件后提交并推送：

```powershell
git add 复习网站
git commit -m "更新复习内容"
git push origin main
```

推送后 Actions 会自动重新发布。可在仓库的 **Actions** 页面查看部署进度，在 **Settings → Pages** 查看环境和访问地址。

## 项目结构

```text
.github/workflows/deploy-pages.yml  GitHub Pages 自动部署
README.md                           使用与维护说明
复习网站/
  index.html                        网站入口
  app.js                            交互、自测、错题本与 AI 助教
  styles.css                        响应式布局和明暗主题
  data.js                           工作区原题库
  ai-extra*.js                      AI 拓展题（100 单选 + 30 判断）
  assets/                           题目图片
  使用说明.md                       网站功能说明
```

## 安全说明

模型 API 地址、API Key 和聊天记录只保存在用户浏览器的 `localStorage`，不会写入仓库。题库和部署工作流不包含任何密钥，也不需要配置 Actions Secrets。请勿把个人 API Key、GitHub 密码或访问令牌提交到仓库。

