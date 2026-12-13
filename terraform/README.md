# Terraform Infrastructure as Code — CourseHub Cloud (Owned by TV1)

> Hạng mục điểm cộng **+0,5 điểm** (Mục 5.2).
> Toàn bộ thư mục `terraform/**` thuộc quyền sở hữu của **TV1**.

## Nguyên tắc bảo mật bắt buộc
- **KHÔNG BAO GIỜ** commit `terraform.tfvars`, `*.tfstate`, `*.tfstate.*`, hay file JSON Service Account lên Git.
- Chỉ đưa `terraform.tfvars.example` (chứa giá trị mẫu giả lập) lên repository.
- Region mặc định: **Singapore** (`asia-southeast1` trên GCP hoặc `ap-southeast-1` trên AWS).

## Quy trình thao tác chuẩn
```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
terraform init
terraform plan
terraform apply
```

## Dọn sạch tài nguyên sau khi chấm (tránh phát sinh chi phí)
```bash
terraform destroy
```
